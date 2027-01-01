import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  StudentAbovePipe,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { IepSummary } from '../data-access/models';
import { NewDrafts } from '../data-access/new-drafts';
import { PartDialog } from '../feature-iep/iep-dialog';
import { ReopenDialog, ReopenResult } from '../feature-iep/reopen-dialog';
import { DraftRefusalAlert } from '../ui/draft-refusal';
import { IEP_STYLES, IepStatusTag, IepStudentLinePipe, IepStudentNamePipe } from '../ui/iep-ui';

/** Every IEP of a student, the newest first, each linking to its own page. */
@Component({
  selector: 'app-student-ieps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    DraftRefusalAlert,
    LoadFailed,
    LocalNamePipe,
    PageHeader,
    StudentAbovePipe,
    IepStudentNamePipe,
    IepStatusTag,
    IepStudentLinePipe,
    MatButton,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  providers: [IepStore, NewDrafts],
  template: `
    @let who = student.value();
    <app-page-header
      [title]="'iep.list.title' | transloco"
      [subtitle]="who ? (who | iepStudentLine) : ''"
      [above]="who ? (who.id | studentAbove: (who | iepStudentName)) : []"
    >
      <div actions>
        @if (ieps()) {
          <a matButton="outlined" [routerLink]="['/diagnosis/students', studentId()]">{{
            'iep.diagnosisPage' | transloco
          }}</a>
        }
      </div>
    </app-page-header>
    <app-draft-refusal [refusal]="drafts.refusal()" />
    @if (ieps(); as list) {
      @for (i of list; track i.id) {
        <section class="card">
          <div class="title">
            <h2 class="card-title">
              <a [routerLink]="['/iep/ieps', i.id]">
                {{ 'iep.list.from' | transloco }} <bdi>{{ i.createdAt | appDate }}</bdi>
              </a>
            </h2>
            <app-iep-status [status]="i.status" />
          </div>
          <dl class="fields">
            @if (i.status === 'Draft') {
              <dt>{{ 'iep.activateBy' | transloco }}</dt>
              <dd>
                <bdi>{{ i.activateBy | appDate }}</bdi>
              </dd>
            }
            @for (day of days; track day) {
              @if (i[day]; as date) {
                <dt>{{ 'iep.' + day | transloco }}</dt>
                <dd>
                  <bdi>{{ date | appDate }}</bdi>
                </dd>
              }
            }
            <dt>{{ 'iep.ageRange' | transloco }}</dt>
            <dd>
              <bdi>{{
                i.ageRange ? (i.ageRange | localName) : ('iep.setUp.noRange' | transloco)
              }}</bdi>
            </dd>
            <dt>{{ 'iep.template' | transloco }}</dt>
            <dd>
              <bdi>{{ i.template | localName }}</bdi>
            </dd>
          </dl>
          @if (i.canMakeNewDraft || i.canPrepareNext || i.canReopen) {
            <div class="actions">
              @if (i.canMakeNewDraft) {
                <button
                  matButton="outlined"
                  type="button"
                  [appWaits]="drafts.making()"
                  (click)="makeDraft()"
                >
                  {{ 'iep.list.newDraft.open' | transloco }}
                </button>
              }
              @if (i.canPrepareNext) {
                <button
                  matButton="outlined"
                  type="button"
                  [appWaits]="drafts.making()"
                  (click)="drafts.prepareNext(i.id, outdated)"
                >
                  {{ 'iep.next.prepare.open' | transloco }}
                </button>
              }
              @if (i.canReopen) {
                <button matButton="outlined" type="button" (click)="reopen(i.id)">
                  {{ 'iep.reopen.open' | transloco }}
                  <!-- Several can have this button. -->
                  <span class="cdk-visually-hidden">{{ i.createdAt | appDate }}</span>
                </button>
              }
            </div>
          }
        </section>
      } @empty {
        <section class="card">
          <p class="empty">{{ 'iep.list.empty' | transloco }}</p>
          <p class="muted">{{ 'iep.list.emptyHint' | transloco }}</p>
          @if (newDraft.value()?.canMake) {
            <div class="actions">
              <button
                matButton="outlined"
                type="button"
                [appWaits]="drafts.making()"
                (click)="makeDraft()"
              >
                {{ 'iep.list.newDraft.open' | transloco }}
              </button>
            </div>
          } @else if (newDraft.failed()) {
            <app-load-failed (retry)="newDraft.reload()" />
          }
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
      .empty {
        margin-block-end: 4px;
        font-weight: 500;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-start: 12px;
      }
    `,
  ],
})
export class StudentIeps implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly router = inject(Router);
  /** Of the IEP that is being reopened. The list itself has none open. */
  private readonly store = inject(IepStore);
  protected readonly drafts = inject(NewDrafts);
  private readonly reopening = new PartDialog<ReopenDialog, null, ReopenResult>(ReopenDialog);

  readonly studentId = input.required<string>();
  protected readonly days = ['startDate', 'endDate'] as const;
  /** For the title, which does without the name when it cannot be read. */
  protected readonly student = Loaded.following(() => this.api.student(this.studentId()));
  protected readonly ieps = signal<IepSummary[] | null>(null);
  protected readonly failed = signal(false);
  /** Why this reader gets no list. Trying again is of no use. */
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();
  protected readonly outdated = (): void => this.again.next();
  /** Whether a new Draft can be made, when there is no IEP to say it: the only one was deleted. */
  protected readonly newDraft = new Loaded(() =>
    this.ieps()?.length === 0 ? this.api.newDraft(this.studentId()) : null,
  );

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        switchMap(() => {
          this.ieps.set(null);
          this.failed.set(false);
          this.error.set(null);
          return this.api.ofStudent(this.studentId()).pipe(
            catchError((e: ApiError) => {
              this.error.set(iepErrorKey(e));
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.ieps.set(list);
        this.newDraft.value.set(null);
        this.newDraft.reload();
      });
  }

  hasUnsavedChanges(): boolean {
    return this.reopening.hasUnsavedChanges();
  }

  /** After a cancelled or a deleted one, from the last approved diagnosis. */
  protected makeDraft(): void {
    void this.drafts.fromDiagnosis(this.studentId(), this.outdated);
  }

  /** The dialog reads the IEP first, to send its newest version. Reopened, it opens at once. */
  protected reopen(id: string): void {
    this.drafts.refusal.set(null);
    this.store.open(id);
    this.reopening.open(null, (result) => {
      if (result === 'reopened') {
        void this.router.navigate(['/iep/ieps', id]);
        return;
      }
      const key = this.store.error();
      if (key) this.drafts.refusal.set({ key, draftIepId: null });
      if (key || result) this.outdated();
    });
  }
}
