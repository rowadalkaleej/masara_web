import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { appDateText, translationChanges, TextLangDirective } from '@shared';
import { ReportChange, ReportSkill, SkillProgress } from '../data-access/report-models';
import { shownResult } from '../data-access/session-values';
import { plainMeasure } from '../feature-my-iep/my-status';
import { isolated } from '../ui/iep-ui';

/** What changed about a skill in the period of a report, each with its reason when there is one, and what the follow-up check said. */
@Component({
  selector: 'app-skill-changes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, TextLangDirective],
  template: `
    <ul>
      @for (c of changes(); track $index) {
        <li>
          {{ c.text }}
          @if (c.reason) {
            <p class="reason">
              <bdi>{{ c.reason }}</bdi>
            </p>
          }
        </li>
      }
      @if (skill().progress?.followUpCheck; as check) {
        <li>{{ 'iep.report.check.' + check | transloco }}</li>
      }
    </ul>
  `,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .reason {
      margin: 0;
      white-space: pre-wrap;
      color: var(--color-text-secondary);
    }
  `,
})
export class SkillChanges {
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();
  private readonly inWords = plainMeasure();

  readonly skill = input.required<ReportSkill>();

  protected readonly changes = computed(() => {
    this.translations();
    const { changes = [], progress } = this.skill();
    return changes.map((change) => ({
      text: this.changeText(change, progress),
      reason: 'reason' in change ? change.reason : undefined,
    }));
  });

  private changeText(change: ReportChange, progress: SkillProgress | undefined): string {
    const on = isolated(this.dateText(change.date));
    if (change.kind !== 'TargetChanged') return this.t(change.kind, { on });
    const { from = null, to = null } = change;
    // A target that was set for the first time has no value before, and one that was taken away none after.
    if (to === null) return this.t('TargetChanged', { on });
    const params = { on, to: this.valueText(to, progress) };
    return from === null
      ? this.t('TargetSet', params)
      : this.t('TargetMoved', { ...params, from: this.valueText(from, progress) });
  }

  /** Of a skill that is not started or stopped the report has no measure, so the number stands alone. */
  private valueText(value: number, progress: SkillProgress | undefined): string {
    if (!progress) return isolated(value);
    const { measurementType, unit = null } = progress;
    return this.inWords(shownResult(value, measurementType), { measurementType, unit });
  }

  private t(key: string, params: Record<string, unknown>): string {
    return this.transloco.translate(`iep.report.changes.${key}`, params);
  }
}
