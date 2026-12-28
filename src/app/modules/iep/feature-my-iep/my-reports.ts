import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, Loaded, Tag } from '@shared';
import { ReportsApi } from '../data-access/reports.api';
import { IepIsolatedPipe } from '../ui/iep-ui';

/**
 * The published progress reports of a child, for their guardian, the newest first: on the page of the child and on that of their IEP.
 * Without any there is nothing. The first is outside this module's routes, so it provides its own translations.
 */
@Component({
  selector: 'app-my-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, LoadFailed, RouterLink, Tag, TranslocoPipe],
  providers: [provideTranslocoScope('iep')],
  template: `
    @if (reports.failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.reports.ofChild' | transloco }}</h2>
        <app-load-failed (retry)="reports.reload()" />
      </section>
    } @else if (reports.value()?.length) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.reports.ofChild' | transloco }}</h2>
        <ul>
          @for (r of reports.value(); track r.id) {
            <li>
              <a [routerLink]="['/my-children', studentId(), 'reports', r.id]">{{
                'iep.reports.ofPeriod'
                  | transloco
                    : {
                        from: (r.firstDay | appDate | iepIsolated),
                        to: (r.lastDay | appDate | iepIsolated),
                      }
              }}</a>
              @if (!r.isOpened) {
                <app-tag tone="gold">{{ 'iep.reports.new' | transloco }}</app-tag>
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

  readonly studentId = input.required<string>();
  protected readonly reports = Loaded.following(() => this.api.ofChild(this.studentId()));
}
