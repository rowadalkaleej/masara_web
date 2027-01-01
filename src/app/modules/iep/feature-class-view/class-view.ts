import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Tag,
  Skeleton,
  TextLangDirective,
  Sentence,
} from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { ClassAccommodations } from '../data-access/class-view-models';
import { IepApi } from '../data-access/iep.api';
import { iepErrorKey } from '../data-access/iep.store';
import { IEP_STYLES, IepNamesPipe, IepStudentNamePipe } from '../ui/iep-ui';

/**
 * The accommodations that a teacher applies in class: of one student, which notifications link to, or of all students in their
 * groups who have some, which the home page links to. It shows nothing else of an IEP and has no link into one.
 */
@Component({
  selector: 'app-class-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepNamesPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    PageHeader,
    Tag,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header [title]="'iep.classView.title' | transloco" />
    @if (shown(); as students) {
      @for (s of students; track s.student.id) {
        <section class="card">
          <h2 class="card-title">
            <bdi>{{ s.student | iepStudentName }}</bdi>
          </h2>
          @for (a of s.accommodations; track a.accommodation.id) {
            <div class="accommodation">
              <h3>
                <bdi>{{ a.accommodation | localName }}</bdi>&ngsp;
                @if (a.mark) {
                  <app-tag tone="information">{{
                    'iep.classView.marks.' + a.mark | transloco
                  }}</app-tag>
                }
              </h3>
              <dl class="fields">
                <dt>{{ 'iep.accommodations.type' | transloco }}</dt>
                <dd>{{ 'iep.accommodations.types.' + a.type | transloco }}</dd>
                <dt>{{ 'iep.accommodations.subjects' | transloco }}</dt>
                <dd>
                  @if (a.forAllSubjects) {
                    {{ 'iep.accommodations.allSubjects' | transloco }}
                  } @else {
                    <app-sentence [names]="a.subjects | iepNames" />
                  }
                </dd>
                @if (a.note) {
                  <dt>{{ 'iep.accommodations.note' | transloco }}</dt>
                  <dd class="text">
                    <bdi>{{ a.note }}</bdi>
                  </dd>
                }
              </dl>
            </div>
          } @empty {
            <p class="muted">{{ 'iep.classView.empty' | transloco }}</p>
          }
        </section>
      } @empty {
        <section class="card">
          <p class="muted">{{ 'iep.classView.empty' | transloco }}</p>
        </section>
      }
    } @else if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      h2,
      h3 {
        overflow-wrap: anywhere;
      }
      h3 {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .accommodation + .accommodation {
        margin-block-start: 12px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
    `,
  ],
})
export class ClassView {
  private readonly api = inject(IepApi);
  private readonly injector = inject(Injector);

  /** From the route. Without it, all students in the groups of the caller who have accommodations. */
  readonly studentId = input<string>();
  protected readonly shown = signal<ClassAccommodations[] | null>(null);
  protected readonly failed = signal(false);
  /** Why this reader gets nothing. Trying again is of no use. */
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        switchMap(() => {
          this.shown.set(null);
          this.failed.set(false);
          this.error.set(null);
          return this.read().pipe(
            catchError((e: ApiError) => {
              // The text for the code speaks of IEPs, and this reader is told of none.
              this.error.set(e.status === 404 ? 'iep.classView.notFound' : iepErrorKey(e));
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((students) => {
        this.shown.set(students);
        afterNextRender(() => this.reportSeen(students), { injector: this.injector });
      });
  }

  private read() {
    const studentId = this.studentId();
    return studentId
      ? this.api.classAccommodations(studentId).pipe(map((one) => [one]))
      : this.api.myClassAccommodations();
  }

  /** The marks stay on the page. They are gone when it is opened again, and when this fails they are still there then. */
  private reportSeen(students: readonly ClassAccommodations[]): void {
    const seen = students.flatMap(({ student, lastNewsAt }) =>
      lastNewsAt ? [{ studentId: student.id, lastNewsAt }] : [],
    );
    if (seen.length) this.api.markAccommodationsSeen(seen).subscribe({ error: () => undefined });
  }
}
