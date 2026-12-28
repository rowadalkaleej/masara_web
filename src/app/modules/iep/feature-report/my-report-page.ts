import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ApiError, NavBadgesService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, PageHeader } from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { GuardianReport } from '../data-access/report-models';
import { ReportsApi } from '../data-access/reports.api';
import { IepStudentNamePipe } from '../ui/iep-ui';
import { ReportReader } from './report-reader';

/** A published progress report, for a guardian on a phone, with one button to ask about it. Reading it takes it off what is new. */
@Component({
  selector: 'app-my-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepStudentNamePipe,
    LoadFailed,
    MatButton,
    PageHeader,
    ReportReader,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    @let r = report();
    <app-page-header
      [title]="'iep.report.title' | transloco"
      [subtitle]="r ? (r.content.student | iepStudentName) : ''"
    >
      <a actions matButton="outlined" [routerLink]="['/my-children', studentId()]">
        {{ 'iep.myIep.backToChild' | transloco }}
      </a>
    </app-page-header>
    @if (r) {
      <app-report-reader [content]="r.content" [supervisor]="r.supervisor" [skill]="skill()" />
      <div class="foot">
        @if (r.discussionId; as id) {
          <a matButton="filled" [routerLink]="['/conversations', id]">{{
            'iep.report.ask' | transloco
          }}</a>
        } @else {
          <a
            matButton="filled"
            routerLink="/conversations/report-discussion"
            [queryParams]="{ reportId: r.id }"
            >{{ 'iep.report.ask' | transloco }}</a
          >
        }
      </div>
    } @else if (notFound()) {
      <div class="alert alert-danger" role="alert">{{ 'iep.report.notFound' | transloco }}</div>
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    .foot {
      position: sticky;
      inset-block-end: 0;
      z-index: 1;
      max-inline-size: 48rem;
      margin-inline: auto;
      padding-block: 12px;
      background: var(--color-bg);
    }
    .foot a {
      inline-size: 100%;
      min-block-size: 48px;
      font-size: 16px;
    }
  `,
})
export class MyReportPage {
  private readonly api = inject(ReportsApi);
  private readonly badges = inject(NavBadgesService);

  readonly studentId = input.required<string>();
  readonly reportId = input.required<string>();
  /** `?skill=`: the skill that is open. */
  readonly skill = input<string>();

  protected readonly report = signal<GuardianReport | null>(null);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly again = new Subject<void>();

  private readonly address = computed(() => ({
    student: this.studentId(),
    report: this.reportId(),
  }));

  constructor() {
    merge(toObservable(this.address), this.again)
      .pipe(
        switchMap(() => {
          const { student, report } = this.address();
          this.report.set(null);
          this.notFound.set(false);
          this.failed.set(false);
          return this.api.open(student, report).pipe(
            catchError((e: ApiError) => {
              (e.status === 404 ? this.notFound : this.failed).set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((report) => {
        this.report.set(report);
        // It is not new any more.
        this.badges.refresh(true);
      });
  }
}
