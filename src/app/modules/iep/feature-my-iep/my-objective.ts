import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { appDateText, localText, translationChanges } from '@shared';
import { GuardianObjective, GuardianObjectiveStatus } from '../data-access/guardian-models';
import { IepTextPipe, isolated } from '../ui/iep-ui';

const ICONS: Record<GuardianObjectiveStatus, string> = {
  NotStarted: 'schedule',
  InProgress: 'autorenew',
  Mastered: 'check_circle',
  Stopped: 'stop_circle',
};

/** An objective in words that a guardian knows: what the child learns, how far it is, where it began and where it goes. */
@Component({
  selector: 'app-my-objective',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IepTextPipe, MatIcon],
  template: `
    @let o = objective();
    <h4>
      <bdi>{{ o.performance | iepText }}</bdi>
    </h4>
    <p class="status" [class.mastered]="o.status === 'Mastered'">
      <mat-icon [svgIcon]="icons[o.status]" />
      {{ 'iep.myIep.objective.' + (hasEnded() ? 'ended.' : 'now.') + o.status | transloco }}
    </p>
    @for (part of texts; track part) {
      @if (o[part] | iepText; as text) {
        <p>
          {{ 'iep.myIep.objective.' + part | transloco }} <bdi>{{ text }}</bdi>
        </p>
      }
    }
    @if (measured(); as text) {
      <p>{{ text }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 4px;
      padding-block: 12px;
      overflow-wrap: anywhere;
    }
    :host + :host {
      border-block-start: 1px solid var(--color-border);
    }
    h4,
    p {
      margin: 0;
    }
    h4 {
      font-size: 15px;
      font-weight: 700;
    }
    .status {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 500;
    }
    .mastered {
      color: var(--color-success);
    }
    mat-icon {
      flex: none;
      inline-size: 20px;
      block-size: 20px;
    }
  `,
})
export class MyObjective {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();

  readonly objective = input.required<GuardianObjective>();
  /** The IEP ended, so nothing of it is still to come. */
  readonly hasEnded = input.required<boolean>();

  protected readonly icons = ICONS;
  protected readonly texts = ['condition', 'criterion'] as const;

  /** "It began at 4 out of 10 on 02/03/2026. The aim is 8 out of 10." */
  protected readonly measured = computed(() => {
    this.translations();
    const { baseline, baselineOn, target, direction } = this.objective();
    const texts: string[] = [];
    if (baseline !== null) {
      const value = this.valueText(baseline);
      texts.push(
        baselineOn
          ? this.t('beganOn', { value, on: isolated(this.dateText(baselineOn)) })
          : this.t('began', { value }),
      );
    }
    if (target !== null) {
      const value = this.valueText(target);
      texts.push(this.t('aim', { value: direction ? this.t(direction, { value }) : value }));
    }
    return texts.join(' ');
  });

  private valueText(n: number): string {
    const { measurementType, unit } = this.objective();
    const value = isolated(n);
    if (measurementType !== 'Quantity') return this.t(measurementType, { value });
    const inUnit = localText(this.language.code(), unit);
    return inUnit ? `${value} ${isolated(inUnit)}` : value;
  }

  private t(key: string, params: Record<string, string>): string {
    return this.transloco.translate(`iep.myIep.measure.${key}`, params);
  }
}
