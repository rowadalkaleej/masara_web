import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective } from '@shared';
import { ReportVersion } from '../data-access/report-models';
import { IepIsolatedPipe } from '../ui/iep-ui';

/** All versions of a report, for the staff, the newest first. The list is closed until somebody asks for it. */
@Component({
  selector: 'app-report-versions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, RouterLink, TranslocoPipe, TextLangDirective],
  template: `
    <details class="versions">
      <summary>{{ 'iep.report.versions.title' | transloco: { n: versions().length } }}</summary>
      <ul>
        @for (v of versions(); track v.id) {
          @let name = 'iep.reports.version' | transloco: { n: v.versionNumber };
          <li>
            @if (v.id === shownId()) {
              <strong aria-current="true">{{ name }}</strong>
            } @else {
              <a [routerLink]="['/iep/reports', v.id]">{{ name }}</a>
            }
            ·
            @if (v.iepReopenedOn) {
              {{
                'iep.report.versions.beforeReopening'
                  | transloco: { date: (v.iepReopenedOn | appDate | iepIsolated) }
              }}
            } @else {
              {{ 'iep.report.statuses.' + v.status | transloco }}
            }
            @if (v.publishedAt) {
              · <bdi>{{ v.publishedAt | appDate }}</bdi>
            }
          </li>
        }
      </ul>
    </details>
  `,
  styles: `
    summary {
      padding-block: 8px;
      font-weight: 500;
      color: var(--color-primary);
      cursor: pointer;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 4px;
    }
  `,
})
export class ReportVersions {
  readonly versions = input.required<readonly ReportVersion[]>();
  /** The one that is open on the page. */
  readonly shownId = input.required<string>();
}
