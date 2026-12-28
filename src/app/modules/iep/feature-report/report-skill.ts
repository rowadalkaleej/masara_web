import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { appDateText, localText, translationChanges } from '@shared';
import { GuardianProvider } from '../data-access/guardian-models';
import { ObjectiveChartData } from '../data-access/progress-models';
import { ReportChange, ReportSkill, SkillProgress } from '../data-access/report-models';
import { shownResult } from '../data-access/session-values';
import { plainMeasure } from '../feature-my-iep/my-status';
import { IepTextPipe, isolated } from '../ui/iep-ui';
import { ObjectiveChart } from '../ui/objective-chart';
import { SkillSteps } from '../ui/skill-steps';
import { SupervisorSays } from './supervisor-says';

/** One skill of a report: its numbers, its chart, what changed and why, and what the Supervisor says of it. */
@Component({
  selector: 'app-report-skill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, MatButton, ObjectiveChart, SkillSteps, SupervisorSays, TranslocoPipe],
  template: `
    @let s = skill();
    <button matButton="outlined" class="back" type="button" (click)="closed.emit()">
      {{ 'iep.report.backToLetter' | transloco }}
    </button>
    <h2 #title tabindex="-1">
      <bdi>{{ s.name | iepText }}</bdi>
    </h2>
    @if (s.progress; as p) {
      <app-skill-steps [progress]="p" />
      @if (numbers().length) {
        <dl class="numbers">
          @for (n of numbers(); track n.key) {
            <div>
              <dt>{{ 'iep.report.numbers.' + n.key | transloco }}</dt>
              <dd>
                <bdi dir="ltr">{{ n.value }}</bdi>
              </dd>
            </div>
          }
        </dl>
        <p class="measure">
          {{ measure() }}
          @if (p.direction === 'LowerIsBetter') {
            {{ 'iep.report.lowerIsBetter' | transloco }}
          }
        </p>
      }
      @if (baseline(); as text) {
        <p class="baseline">{{ text }}</p>
      }
      @if (chart(); as c) {
        <app-objective-chart [chart]="c" [isForGuardian]="true" />
      }
    }
    @if (changes().length || s.progress?.followUpCheck) {
      <section class="changes">
        <h3>{{ 'iep.report.changed' | transloco }}</h3>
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
          @if (s.progress?.followUpCheck; as check) {
            <li>{{ 'iep.report.check.' + check | transloco }}</li>
          }
        </ul>
      </section>
    }
    @if (s.comment; as comment) {
      <app-supervisor-says [text]="comment" [supervisor]="supervisor()" />
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 18px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
    .back {
      min-block-size: 48px;
    }
    h2 {
      margin: 16px 0 8px;
      font-size: 24px;
      line-height: 1.35;
      color: var(--color-primary-ink);
    }
    .numbers {
      display: flex;
      flex-wrap: wrap;
      gap: 16px 32px;
      margin: 24px 0 8px;
    }
    dt {
      font-size: 16px;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      font-size: 40px;
      font-weight: 700;
      line-height: 1.2;
      color: var(--color-primary-ink);
      font-variant-numeric: tabular-nums;
    }
    p {
      margin: 0;
    }
    app-skill-steps,
    .measure,
    .baseline {
      font-size: 16px;
      color: var(--color-text-secondary);
    }
    app-objective-chart,
    app-supervisor-says {
      margin-block-start: 24px;
    }
    h3 {
      margin: 32px 0 0;
      font-size: 20px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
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
      white-space: pre-wrap;
      color: var(--color-text-secondary);
    }
  `,
})
export class ReportSkillView {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();
  private readonly inWords = plainMeasure();

  readonly skill = input.required<ReportSkill>();
  readonly supervisor = input.required<GuardianProvider | null>();
  readonly closed = output<void>();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  /** The start of the period, now and the target, as far as they are known. */
  protected readonly numbers = computed(() => {
    const progress = this.skill().progress;
    if (!progress) return [];
    const { start, now, target, measurementType } = progress;
    const sign = measurementType === 'PercentCorrect' ? '%' : '';
    return [
      { key: 'start', value: start?.value ?? null },
      { key: 'now', value: now?.value ?? null },
      { key: 'target', value: target },
    ].flatMap(({ key, value }) =>
      value === null ? [] : [{ key, value: `${shownResult(value, measurementType)}${sign}` }],
    );
  });

  /** What the numbers count: "Score out of 10". */
  protected readonly measure = computed(() => {
    this.translations();
    const progress = this.skill().progress;
    if (!progress) return '';
    const { measurementType, unit } = progress;
    if (measurementType !== 'Quantity') return this.t(`measure.${measurementType}`);
    const inUnit = localText(this.language.code(), unit);
    return inUnit ? this.t('measure.Quantity', { unit: isolated(inUnit) }) : '';
  });

  protected readonly baseline = computed(() => {
    this.translations();
    const progress = this.skill().progress;
    if (!progress?.baseline) return null;
    const { value, date } = progress.baseline;
    return this.t(date ? 'baselineOn' : 'baseline', {
      value: this.valueText(value, progress),
      on: isolated(this.dateText(date)),
    });
  });

  /** The results and the target. The baseline is a sentence above, and what changed is told below. */
  protected readonly chart = computed((): ObjectiveChartData | null => {
    const progress = this.skill().progress;
    if (!progress?.points.length) return null;
    const { measurementType, unit, direction, target, points } = progress;
    return {
      objectiveId: '',
      measurementType,
      unit: unit ?? null,
      direction,
      target,
      baseline: null,
      points: points.map(({ value, date }, i) => ({
        sessionId: String(i),
        heldDate: date,
        value,
        belowMinimum: false,
      })),
      followUpChecks: [],
      changes: [],
    };
  });

  protected readonly changes = computed(() => {
    this.translations();
    const { changes = [], progress } = this.skill();
    return changes.map((change) => ({
      text: this.changeText(change, progress),
      reason: 'reason' in change ? change.reason : undefined,
    }));
  });

  focus(): void {
    this.title().nativeElement.focus();
  }

  private changeText(change: ReportChange, progress: SkillProgress | undefined): string {
    const on = isolated(this.dateText(change.date));
    if (change.kind !== 'TargetChanged') return this.t(`changes.${change.kind}`, { on });
    const { from = null, to = null } = change;
    // A target that was set for the first time has no value before, and one that was taken away none after.
    if (!progress || to === null) return this.t('changes.TargetChanged', { on });
    const params = { on, to: this.valueText(to, progress) };
    return from === null
      ? this.t('changes.TargetSet', params)
      : this.t('changes.TargetMoved', { ...params, from: this.valueText(from, progress) });
  }

  private valueText(value: number, { measurementType, unit }: SkillProgress): string {
    return this.inWords(shownResult(value, measurementType), {
      measurementType,
      unit: unit ?? null,
    });
  }

  private t(key: string, params: Record<string, unknown> = {}): string {
    return this.transloco.translate(`iep.report.${key}`, params);
  }
}
