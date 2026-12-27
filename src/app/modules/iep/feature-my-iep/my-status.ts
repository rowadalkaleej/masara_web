import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Tag, localText } from '@shared';
import { GuardianObjective, GuardianObjectiveStatus } from '../data-access/guardian-models';
import { isolated } from '../ui/iep-ui';

const ICONS: Record<GuardianObjectiveStatus, string> = {
  NotStarted: 'schedule',
  InProgress: 'autorenew',
  Mastered: 'check_circle',
  Stopped: 'stop_circle',
};

/** How it stands with an objective, as a sentence that a guardian knows, in a label with an icon. */
@Component({
  selector: 'app-my-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon, Tag, TranslocoPipe],
  template: `
    <p class="status">
      <mat-icon class="masara-icon-sm" [svgIcon]="icons[status()]" />
      <app-tag [tone]="status() === 'Mastered' ? 'success' : 'neutral'">{{
        'iep.myIep.objective.' + (hasEnded() ? 'ended.' : 'now.') + status() | transloco
      }}</app-tag>
    </p>
  `,
  styles: `
    .status {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
    }
    mat-icon {
      flex: none;
    }
  `,
})
export class MyStatus {
  readonly status = input.required<GuardianObjectiveStatus>();
  /** The IEP ended, so nothing of it is still to come. */
  readonly hasEnded = input.required<boolean>();
  protected readonly icons = ICONS;
}

/** A value of an objective in plain words: "7 out of 10", "70% correct" or "3 times". Call it in an injection context. */
export function plainMeasure(): (
  value: number,
  objective: Pick<GuardianObjective, 'measurementType' | 'unit'>,
) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  return (n, { measurementType, unit }) => {
    const value = isolated(n);
    if (measurementType !== 'Quantity') {
      return transloco.translate(`iep.myIep.measure.${measurementType}`, { value });
    }
    const inUnit = localText(language.code(), unit);
    return inUnit ? `${value} ${isolated(inUnit)}` : value;
  };
}
