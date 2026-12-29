import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, Loaded } from '@shared';
import { OverviewReason } from '../data-access/overview-models';
import { OverviewApi } from '../data-access/overview.api';
import { IEP_STYLES, IepIsolatedPipe } from '../ui/iep-ui';
import { MasteryConfirming } from './mastery-confirming';
import { OverviewReasonLine } from './overview-reason';

const isSame = (a: OverviewReason, b: OverviewReason) =>
  a.kind === b.kind &&
  a.subjectId === b.subjectId &&
  a.waitingDays === b.waitingDays &&
  a.objective?.ar === b.objective?.ar &&
  a.objective?.en === b.objective?.en;

/** What an opened row says, read when it is opened: the other reasons, and how the IEP goes. */
@Component({
  selector: 'app-overview-student',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    LoadFailed,
    OverviewReasonLine,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    @if (read.value(); as s) {
      @for (r of others(); track $index) {
        <app-overview-reason [reason]="r" [student]="s.student" [branchId]="s.branchId" />
      }
      <dl class="fields">
        @if (s.iep; as iep) {
          <dt>{{ 'iep.progress.title' | transloco }}</dt>
          <dd class="percent">
            {{ iep.progress.percent === null ? '—' : (iep.progress.percent + '%' | iepIsolated) }}
          </dd>
          <dt>{{ 'iep.overview.facts.objectives' | transloco }}</dt>
          <dd>
            {{
              'iep.overview.facts.of'
                | transloco: { n: iep.progress.mastered, total: iep.progress.of }
            }}
          </dd>
          <dt>{{ 'iep.overview.facts.sessions' | transloco }}</dt>
          <dd>
            {{ 'iep.overview.facts.of' | transloco: { n: iep.sessionsHeld, total: iep.sessions } }}
          </dd>
          <dt>{{ 'iep.overview.facts.flags' | transloco }}</dt>
          <dd>{{ iep.openFlags }}</dd>
        }
        <dt>{{ 'iep.overview.facts.report' | transloco }}</dt>
        <dd>
          {{
            'iep.overview.report.' + s.report.status
              | transloco: { on: (s.report.publishedOn | appDate | iepIsolated) }
          }}
        </dd>
      </dl>
      @if (!s.iep) {
        <p class="muted">{{ 'iep.overview.noIep' | transloco }}</p>
      } @else if (s.iep.endedHow) {
        <p class="muted">
          {{
            'iep.overview.ended.' + s.iep.endedHow
              | transloco: { on: (s.iep.endedOn | appDate | iepIsolated) }
          }}
        </p>
      }
      <a [routerLink]="['/iep/students', s.student.id]">{{
        'iep.overview.openIeps' | transloco
      }}</a>
    } @else if (read.failed()) {
      <app-load-failed (retry)="read.reload()" />
    } @else {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 16px;
        padding-block: 8px;
        padding-inline-start: 16px;
        border-inline-start: 4px solid var(--color-border);
      }
      p {
        margin: 0;
      }
      .fields {
        font-size: 16px;
        font-variant-numeric: tabular-nums;
      }
    `,
  ],
})
export class OverviewStudentDetails {
  private readonly api = inject(OverviewApi);
  private readonly confirming = inject(MasteryConfirming);

  readonly studentId = input.required<string>();
  /** The reason on the row itself; null when it has none. */
  readonly shown = input<OverviewReason | null>(null);

  protected readonly read = Loaded.following(() => {
    this.confirming.answers();
    return this.api.student(this.studentId());
  });
  protected readonly others = computed(() => {
    const [all, shown] = [this.read.value(), this.shown()];
    const reasons = all ? [...all.decisions, ...all.looks] : [];
    // Without ids two can say the same. Only one of them is on the row.
    const at = shown ? reasons.findIndex((r) => isSame(r, shown)) : -1;
    return reasons.filter((_, i) => i !== at);
  });
}
