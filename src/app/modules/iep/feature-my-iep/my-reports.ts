import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { loadReportRequest } from '@modules/conversations';
import { AppDatePipe, LoadFailed, Loaded, Tag, Sentence } from '@shared';
import { ReportsApi } from '../data-access/reports.api';
import { IepIsolatedPipe, leadTo } from '../ui/iep-ui';
import { IepReportTitlePipe } from '../ui/report-title';

/**
 * The published progress reports of a child, for their guardian, the newest first: on the page of the child and on that of their IEP.
 * On the page of the child the guardian asks for one, also when there is none: that says nothing about an IEP. On the other page there is
 * nothing without any. The first is outside this module's routes, so it provides its own translations.
 */
@Component({
  selector: 'app-my-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepReportTitlePipe,
    LoadFailed,
    MatButton,
    RouterLink,
    Tag,
    TranslocoPipe,
    Sentence,
  ],
  providers: [provideTranslocoScope('iep')],
  template: `
    @if (reports.failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.reports.ofChild' | transloco }}</h2>
        <app-load-failed (retry)="reports.reload()" />
      </section>
    } @else if (shown(); as list) {
      <section class="card">
        <div class="head">
          <h2 #heading id="reports" class="card-title" tabindex="-1">
            {{ 'iep.reports.ofChild' | transloco }}
          </h2>
          @if (canAsk()) {
            <button matButton="outlined" type="button" (click)="ask()">
              {{ 'iep.reports.request.ask' | transloco }}
            </button>
          }
        </div>
        @if (!list.length) {
          <p class="muted">{{ 'iep.reports.request.none' | transloco }}</p>
        }
        <ul>
          @for (r of list; track r.id) {
            <li>
              <a [routerLink]="['/my-children', studentId(), 'reports', r.id]"
                ><app-sentence [text]="r | iepReportTitle"
              /></a>
              @if (!r.isOpened) {
                <app-tag tone="information">{{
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
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .head .card-title {
      margin: 0;
    }
    p {
      margin: 8px 0 0;
    }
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
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);

  readonly studentId = input.required<string>();
  readonly canAsk = input(true);
  protected readonly reports = Loaded.following(() => this.api.ofChild(this.studentId()));
  /** Null when there is nothing to show. */
  protected readonly shown = computed(() => {
    const list = this.reports.value();
    return list?.length || this.canAsk() ? list : null;
  });
  /** The dialog is on its way. The button stays enabled, so that it has the focus again afterwards. */
  private opening = false;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // `#reports`, from the message about a withdrawn report. The list comes after the page, too late for the browser to go there.
    effect(() => {
      const heading = this.heading()?.nativeElement;
      if (heading && this.router.parseUrl(this.router.url).fragment === heading.id) leadTo(heading);
    });
  }

  /** The guardian asks for a report outside the usual times. */
  protected async ask(): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    try {
      const open = await loadReportRequest();
      await open(this.injector, this.studentId());
    } finally {
      this.opening = false;
    }
  }
}
