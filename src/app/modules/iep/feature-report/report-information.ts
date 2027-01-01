import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { objectiveFragment } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, TextLangDirective } from '@shared';
import { ReportInformation, ReportSession } from '../data-access/report-models';
import { IepIsolatedPipe, IepTextPipe } from '../ui/iep-ui';
import { IepSessionNamePipe } from '../ui/session-text';

/** Why a session is there, as translation keys: it is not finished, was entered late, or both. */
const stateKeysOf = ({ status, isEnteredLate }: ReportSession): string[] => [
  ...(status === 'Complete' ? [] : [`iep.report.information.sessions.${status}`]),
  ...(isEnteredLate ? ['iep.sessions.marks.enteredLate'] : []),
];

/** What the staff can know of the period of a report without having to decide anything. Closed at first, and not there when it is empty. */
@Component({
  selector: 'app-report-information',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepSessionNamePipe,
    IepTextPipe,
    LocalNamePipe,
    RouterLink,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    @if (count(); as n) {
      <details class="card">
        <summary class="title">{{ 'iep.report.information.title' | transloco: { n } }}</summary>
        <ul>
          @for (f of information().flags; track f.objectiveId + f.kind) {
            <li>
              <a [routerLink]="['/iep/ieps', iepId()]" [fragment]="fragment(f.objectiveId)"
                ><bdi>{{ f.performance | iepText }}</bdi></a
              >
              <p>
                {{
                  'iep.report.information.flags.' + f.kind
                    | transloco: { date: (f.since | appDate | iepIsolated) }
                }}
              </p>
            </li>
          }
          @for (s of information().sessions; track s.id) {
            <li>
              <a [routerLink]="['/iep/sessions', s.id]"
                ><bdi>{{ s.service | localName }}</bdi> ·
                {{ { number: s.number, total: null } | iepSessionName }}</a
              >
              <p>
                @if (s.heldDate) {
                  <bdi>{{ s.heldDate | appDate }}</bdi>
                } @else {
                  {{
                    'iep.report.information.planned'
                      | transloco: { date: (s.plannedDate | appDate | iepIsolated) }
                  }}
                }
                @for (key of stateKeys(s); track key) {
                  · {{ key | transloco }}
                }
              </p>
            </li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 16px;
    }
    summary {
      min-block-size: 44px;
      align-content: center;
      font-weight: 700;
      color: var(--color-primary-ink);
      cursor: pointer;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 12px;
      border-block-start: 1px solid var(--color-border);
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
      color: var(--color-text-secondary);
    }
  `,
})
export class ReportInformationCard {
  readonly information = input.required<ReportInformation>();
  readonly iepId = input.required<string>();

  protected readonly count = computed(
    () => this.information().flags.length + this.information().sessions.length,
  );
  protected readonly fragment = objectiveFragment;
  protected readonly stateKeys = stateKeysOf;
}
