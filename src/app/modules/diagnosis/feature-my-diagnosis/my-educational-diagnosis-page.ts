import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ChildAbovePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { GuardianDiagnosis } from '../data-access/guardian-models';
import { MyChildDiagnosisApi } from '../data-access/my-child-diagnosis.api';
import { DX_STYLES } from '../ui/diagnosis-ui';
import { MySectionCard } from './my-section-card';

/** An approved educational diagnosis for the guardian of the child, in plain words: the result, then each section. */
@Component({
  selector: 'app-my-educational-diagnosis-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    ChildAbovePipe,
    LoadFailed,
    LocalNamePipe,
    MySectionCard,
    PageHeader,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.educational.title' | transloco"
      [above]="
        studentId()
          | childAbove
            : null
            : [
                {
                  labelKey: 'diagnosis.studentPage.title',
                  link: ['/my-children', studentId(), 'diagnosis'],
                },
              ]
      "
    />
    @if (diagnosis(); as d) {
      <section class="card result">
        <h2 class="card-title">{{ 'diagnosis.approval.result' | transloco }}</h2>
        <p class="outcome">
          {{ 'diagnosis.myDiagnosis.outcomes.' + d.outcome | transloco }}
        </p>
        <dl class="fields">
          <dt>{{ 'diagnosis.approval.category' | transloco }}</dt>
          <dd>
            <bdi>{{ d.category | localName }}</bdi>
          </dd>
          @if (d.degree) {
            <dt>{{ 'diagnosis.approval.degree' | transloco }}</dt>
            <dd>{{ 'diagnosis.approval.degrees.' + d.degree | transloco }}</dd>
          }
          <dt>{{ 'diagnosis.myDiagnosis.approvedOn' | transloco }}</dt>
          <dd>
            <bdi>{{ d.approvedAt | appDate }}</bdi>
          </dd>
          @if (d.recommendations) {
            <dt>{{ 'diagnosis.approval.recommendations' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ d.recommendations }}</bdi>
            </dd>
          }
        </dl>
      </section>
      @if (d.sections.length) {
        <section class="card">
          <h2 class="card-title">{{ 'diagnosis.myDiagnosis.howToRead.title' | transloco }}</h2>
          <ul>
            @for (key of reading(); track key) {
              <li>{{ 'diagnosis.myDiagnosis.howToRead.' + key | transloco }}</li>
            }
          </ul>
        </section>
      }
      @for (s of d.sections; track s.id) {
        <app-my-section-card [section]="s" />
      }
    } @else if (missing()) {
      <div class="alert alert-danger" role="alert">
        {{ 'diagnosis.myDiagnosis.notFound' | transloco }}
      </div>
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: [
    DX_STYLES,
    `
      .outcome {
        margin: 0 0 12px;
        font-weight: 500;
      }
      ul {
        display: grid;
        gap: 8px;
        margin: 0;
        padding-inline-start: 16px;
      }
      app-my-section-card {
        display: block;
        margin-block-start: 16px;
      }
    `,
  ],
})
export class MyEducationalDiagnosisPage {
  private readonly api = inject(MyChildDiagnosisApi);

  readonly studentId = input.required<string>();
  readonly id = input.required<string>();
  protected readonly diagnosis = signal<GuardianDiagnosis | null>(null);
  protected readonly missing = signal(false);
  protected readonly failed = signal(false);
  protected readonly again = new Subject<void>();

  private readonly address = computed(() => ({ studentId: this.studentId(), id: this.id() }));

  /** What the sections have, so that nothing is explained that is not there. */
  protected readonly reading = computed(() => {
    const sections = this.diagnosis()?.sections ?? [];
    const items = sections.flatMap((s) => s.items);
    return [
      ...(items.some((i) => i.rating !== null) ? ['rating'] : []),
      ...(sections.some((s) => s.skillAreas.length || s.checklists.length) ? ['percentage'] : []),
      'weakPoint',
    ];
  });

  constructor() {
    merge(toObservable(this.address), this.again)
      .pipe(
        switchMap(() => {
          const { studentId, id } = this.address();
          this.diagnosis.set(null);
          this.missing.set(false);
          this.failed.set(false);
          return this.api.educationalDiagnosis(studentId, id).pipe(
            catchError((e: ApiError) => {
              this.missing.set(e.status === 404);
              this.failed.set(e.status !== 404);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((diagnosis) => this.diagnosis.set(diagnosis));
  }
}
