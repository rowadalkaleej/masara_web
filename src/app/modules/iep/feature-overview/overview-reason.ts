import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective, TextLangDirective } from '@shared';
import { IepStudent } from '../data-access/models';
import { OverviewReason } from '../data-access/overview-models';
import { IepCountPipe } from '../ui/count-text';
import { IepStudentNamePipe, IepTextPipe } from '../ui/iep-ui';
import { MasteryConfirming } from './mastery-confirming';
import { reasonLink } from './reason-link';

/** Why a student is on the overview, for how long, and the one button that acts on it. Whoever only reads has no button. */
@Component({
  selector: 'app-overview-reason',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    IepStudentNamePipe,
    IepTextPipe,
    MatButton,
    RouterLink,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let r = reason();
    <div class="says">
      <p>
        {{ 'iep.overview.reasons.' + r.kind | transloco }}
        @if (r.objective; as objective) {
          <bdi class="objective">{{ objective | iepText }}</bdi>
        }
      </p>
      <p class="muted">
        {{
          r.waitingDays
            ? (r.waitingDays | iepCount: 'iep.overview.waiting')
            : ('iep.overview.sinceToday' | transloco)
        }}
      </p>
    </div>
    @if (r.kind === 'RuleMet' && r.subjectId) {
      <button
        matButton="filled"
        type="button"
        [appWaits]="confirming.busy()"
        (click)="confirming.ask(r)"
      >
        {{ 'iep.actions.confirm.open' | transloco }}
        <span class="cdk-visually-hidden">{{ student() | iepStudentName }}</span>
      </button>
    } @else if (link(); as to) {
      <a
        matButton="outlined"
        [routerLink]="to.link"
        [fragment]="to.fragment"
        [queryParams]="to.queryParams"
      >
        {{ 'iep.overview.actions.' + r.kind | transloco }}
        <span class="cdk-visually-hidden">{{ student() | iepStudentName }}</span>
      </a>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
    }
    .says {
      flex: 1 1 16rem;
      min-inline-size: 0;
    }
    p {
      margin: 0;
      font-size: 16px;
      overflow-wrap: anywhere;
    }
    .muted {
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    .objective {
      font-weight: 500;
    }
    @media (max-width: 600px) {
      button,
      a {
        inline-size: 100%;
      }
    }
  `,
})
export class OverviewReasonLine {
  protected readonly confirming = inject(MasteryConfirming);

  readonly reason = input.required<OverviewReason>();
  readonly student = input.required<IepStudent>();
  readonly branchId = input.required<string>();

  protected readonly link = computed(() =>
    reasonLink(this.reason(), this.student().id, this.branchId()),
  );
}
