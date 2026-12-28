import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, Loaded, Tag } from '@shared';
import { ReportsApi } from '../data-access/reports.api';
import { IepIsolatedPipe, leadTo } from '../ui/iep-ui';
import { IepReportTitlePipe } from '../ui/report-title';

/**
 * The published progress reports of a child, for their guardian, the newest first: on the page of the child and on that of their IEP.
 * Without any there is nothing. The first is outside this module's routes, so it provides its own translations.
 */
@Component({
  selector: 'app-my-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepReportTitlePipe,
    LoadFailed,
    RouterLink,
    Tag,
    TranslocoPipe,
  ],
  providers: [provideTranslocoScope('iep')],
  template: `
    @if (reports.failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.reports.ofChild' | transloco }}</h2>
        <app-load-failed (retry)="reports.reload()" />
      </section>
    } @else if (reports.value()?.length) {
      <section class="card">
        <h2 #heading id="reports" class="card-title" tabindex="-1">
          {{ 'iep.reports.ofChild' | transloco }}
        </h2>
        <ul>
          @for (r of reports.value(); track r.id) {
            <li>
              <a [routerLink]="['/my-children', studentId(), 'reports', r.id]">{{
                r | iepReportTitle
              }}</a>
              @if (!r.isOpened) {
                <app-tag tone="gold">{{
                  (r.updatedOn ? 'iep.reports.updated' : 'iep.reports.new') | transloco
                }}</app-tag>
              } @else if (r.updatedOn) {
                <span class="muted">{{
                  'iep.report.updatedOn' | transloco: { on: (r.updatedOn | appDate | iepIsolated) }
                }}</span>
              }
              @if (r.iepReopenedOn) {
                <app-tag>{{ 'iep.reports.olderVersion' | transloco }}</app-tag>
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
    }
    a {
      padding-block: 12px;
      line-height: 24px;
    }
  `,
})
export class MyReports {
  private readonly api = inject(ReportsApi);
  private readonly router = inject(Router);

  readonly studentId = input.required<string>();
  protected readonly reports = Loaded.following(() => this.api.ofChild(this.studentId()));
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // `#reports`, from the message about a withdrawn report. The list comes after the page, too late for the browser to go there.
    effect(() => {
      const heading = this.heading()?.nativeElement;
      if (heading && this.router.parseUrl(this.router.url).fragment === heading.id) leadTo(heading);
    });
  }
}
