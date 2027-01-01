import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ChildAbovePipe, LoadFailed, PageHeader, Skeleton } from '@shared';
import { openedReport } from '../data-access/opened-report';
import { IepStudentNamePipe } from '../ui/iep-ui';
import { ReportReader } from './report-reader';

/** A published progress report, for a guardian on a phone, with one button to ask about it. */
@Component({
  selector: 'app-my-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ChildAbovePipe,
    IepStudentNamePipe,
    LoadFailed,
    MatButton,
    PageHeader,
    ReportReader,
    RouterLink,
    TranslocoPipe,
    Skeleton,
  ],
  template: `
    @let r = opened.report();
    <app-page-header
      [title]="'iep.report.kinds.' + (r?.kind ?? 'OnDemand') | transloco"
      [subtitle]="r ? (r.content.student | iepStudentName) : ''"
      [above]="studentId() | childAbove: (r ? (r.content.student | iepStudentName) : null)"
    >
      <div actions>
        @if (r) {
          <a
            matButton="outlined"
            [routerLink]="['/my-children', studentId(), 'reports', r.id, 'print']"
            >{{ 'iep.print.print' | transloco }}</a
          >
        }
      </div>
    </app-page-header>
    @if (r) {
      <app-report-reader
        [content]="r.content"
        [about]="r"
        [supervisor]="r.supervisor"
        [skill]="skill()"
      />
      <div class="foot in-reach">
        @if (r.discussionId; as id) {
          <a matButton="filled" [routerLink]="['/conversations', id]">{{
            'iep.report.ask' | transloco
          }}</a>
        } @else {
          <a
            matButton="filled"
            routerLink="/conversations/report-discussion"
            [queryParams]="{ reportId: r.id, studentId: studentId() }"
            >{{ 'iep.report.ask' | transloco }}</a
          >
        }
      </div>
    } @else if (opened.notFound()) {
      <div class="alert alert-danger" role="alert">{{ 'iep.report.notFound' | transloco }}</div>
    } @else if (opened.failed()) {
      <app-load-failed (retry)="opened.retry()" />
    } @else {
      <app-skeleton kind="form" />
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
      font-size: 16px;
    }
  `,
})
export class MyReportPage {
  readonly studentId = input.required<string>();
  readonly reportId = input.required<string>();
  /** `?skill=`: the skill that is open. */
  readonly skill = input<string>();

  protected readonly opened = openedReport(this.studentId, this.reportId, (id) => [
    '/my-children',
    this.studentId(),
    'reports',
    id,
  ]);
}
