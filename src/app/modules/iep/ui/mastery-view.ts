import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag, TagTone, TextLangDirective } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepObjective, ObjectiveMastery } from '../data-access/models';
import { FollowUpCheck } from '../data-access/progress-models';
import { shownResult } from '../data-access/session-values';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe } from './iep-ui';
import { MeasureText } from './measure-text';

/** Where the follow-up check of a Mastered objective stands, in one line: its day, that it is due, or what it said. */
@Component({
  selector: 'app-follow-up-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, MeasureText, Tag, TranslocoPipe, TextLangDirective],
  template: `
    @let o = objective();
    @let c = check();
    @if (c.result; as result) {
      @let says = outcome();
      <app-tag [tone]="says.tone">{{ 'iep.objectives.check.' + says.key | transloco }}</app-tag>
      <span>
        <app-measure-text [value]="value()" [type]="o.measurementType" [unit]="o.unit" />
        · <bdi>{{ result.date | appDate }}</bdi>
      </span>
      @if (c.isBelowMinimum) {
        <span class="muted">{{ 'iep.objectives.check.tooFew' | transloco }}</span>
      }
    } @else if (c.isDue) {
      <app-tag tone="waiting">{{ 'iep.objectives.check.due' | transloco }}</app-tag>
    } @else if (store.asksForWork()) {
      {{ 'iep.objectives.check.again' | transloco: { date: (c.checkOn | appDate | iepIsolated) } }}
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 16px;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class FollowUpCheckView {
  protected readonly store = inject(IepStore);

  readonly check = input.required<FollowUpCheck>();
  readonly objective =
    input.required<Pick<IepObjective, 'measurementType' | 'unit' | 'direction'>>();

  protected readonly value = computed(() => {
    const { result } = this.check();
    return result && shownResult(result.value, this.objective().measurementType);
  });
  /** A result that misses the target is above it when lower is better. */
  protected readonly outcome = computed((): { key: string; tone: TagTone } => {
    const { isHolding } = this.check();
    if (isHolding === null) return { key: 'done', tone: 'neutral' };
    if (isHolding) return { key: 'holding', tone: 'success' };
    // A Supervisor decides what follows.
    const isAbove = this.objective().direction === 'LowerIsBetter';
    return { key: isAbove ? 'above' : 'below', tone: 'waiting' };
  });
}

/** Who confirmed that an objective is Mastered, when and why, and its follow-up check. For the staff only. */
@Component({
  selector: 'app-mastery-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, FollowUpCheckView, IepPersonPipe, TranslocoPipe, TextLangDirective],
  template: `
    @let m = mastery();
    @if (m.followUpCheck; as check) {
      <app-follow-up-check [check]="check" [objective]="objective()" />
    }
    <dl class="fields">
      <dt>{{ 'iep.objectives.masteredBy' | transloco }}</dt>
      <dd>
        <bdi>{{ m.by | iepPerson }}</bdi> · <bdi>{{ m.at | appDate }}</bdi>
      </dd>
      @if (m.reason) {
        <dt>{{ 'iep.objectives.masteryReason' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ m.reason }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 8px;
      }
    `,
  ],
})
export class MasteryView {
  readonly mastery = input.required<ObjectiveMastery>();
  readonly objective = input.required<IepObjective>();
}
