import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective } from '@shared';
import { ScheduleDayChoice, ScheduleWeek } from '../data-access/class-schedule-models';
import { IepDayPipe } from '../ui/day-text';
import { whyKey } from './schedule-ui';

export interface DayOption {
  date: string;
  isDisabled: boolean;
  /** The key of the reason why it cannot be chosen. Null while that is not known. */
  why: string | null;
  fullRoomIds: readonly string[];
}

/** The days of the week for a session. One that the API says nothing about cannot be chosen. */
export function dayOptionsOf(
  week: ScheduleWeek | null,
  choices: readonly ScheduleDayChoice[] | undefined,
): DayOption[] {
  const { startDate = '' } = week?.schedule ?? {};
  return (week?.days ?? [])
    .filter((d) => d.date >= startDate)
    .map(({ date }) => {
      const found = choices?.find((d) => d.date === date);
      return {
        date,
        isDisabled: !found || !!found.refusal,
        why: found?.refusal ? whyKey(found.refusal.code) : null,
        fullRoomIds: found?.fullRoomIds ?? [],
      };
    });
}

/** The days as buttons, one that cannot be chosen with its reason. */
@Component({
  selector: 'app-schedule-days',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepDayPipe, TranslocoPipe, WaitsDirective],
  template: `
    <div class="days">
      @for (d of days(); track d.date) {
        <button
          type="button"
          [class.chosen]="d.date === chosen()"
          [attr.aria-pressed]="chosen() === null ? null : d.date === chosen()"
          [disabled]="!!d.why"
          [appWaits]="waits()"
          [notNow]="d.isDisabled && !d.why && 'iep.classSchedule.why.notKnown'"
          (click)="picked.emit(d.date)"
        >
          {{ d.date | iepDay: 'dayOfWeek' }}
          <small>{{ d.date | iepDay: 'shortDay' }}</small>
          @if (d.why) {
            <small>{{ d.why | transloco }}</small>
          }
        </button>
      }
    </div>
  `,
  styles: `
    .days {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
      gap: 8px;
      margin-block-end: 8px;
    }
    button {
      display: grid;
      align-content: start;
      min-block-size: 64px;
      padding: 8px 4px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-weight: 500;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    small {
      font-size: 12px;
      line-height: 18px;
      font-weight: 400;
    }
    button:disabled,
    button[aria-disabled='true'] {
      border-color: transparent;
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
      cursor: default;
    }
    button.chosen {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: #fff;
    }
  `,
})
export class ScheduleDays {
  readonly days = input.required<readonly DayOption[]>();
  /** Null where a tap acts at once, so that no day stays chosen. */
  readonly chosen = input<string | null | undefined>(null);
  /** Something is being saved or read, so that no day can be picked now. */
  readonly waits = input.required<boolean>();
  readonly picked = output<string>();
}
