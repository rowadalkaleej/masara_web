import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective } from '@shared';
import { ScheduleNextStep } from '../data-access/class-schedule-models';
import { IepCountPipe } from '../ui/count-text';

/** By this id the focus finds its way back to the button. */
export const NEXT_STEP_ID = 'schedule-next-step';

const TEXTS: Record<ScheduleNextStep, { what: string; button: string }> = {
  CopyPreviousWeek: {
    what: 'iep.classSchedule.nextStep.copy.what',
    button: 'iep.classSchedule.nextStep.copy.do',
  },
  Fill: {
    what: 'iep.classSchedule.nextStep.fill.what',
    button: 'iep.classSchedule.nextStep.fill.do',
  },
  ChooseDays: {
    what: 'iep.classSchedule.approve.left',
    button: 'iep.classSchedule.nextStep.choose',
  },
  Approve: {
    what: 'iep.classSchedule.approve.noneLeft',
    button: 'iep.classSchedule.approve.open',
  },
};

/** How many sessions got a day, and how many still have none. */
@Component({
  selector: 'app-planned-count',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepCountPipe, TranslocoPipe],
  template: `
    {{
      'iep.classSchedule.planned'
        | transloco: { sessions: (placed() | iepCount: 'iep.sessionCount') }
    }}
    {{
      (left() ? 'iep.classSchedule.approve.left' : 'iep.classSchedule.approve.noneLeft')
        | transloco: { sessions: (left() | iepCount: 'iep.sessionCount') }
    }}
  `,
})
export class PlannedCount {
  readonly placed = input.required<number>();
  readonly left = input.required<number>();
}

/** What to do next with a week: one sentence and the one gold button of the page. */
@Component({
  selector: 'app-schedule-next-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepCountPipe, MatButton, TranslocoPipe, WaitsDirective],
  template: `
    <section
      class="card next-step"
      [attr.aria-label]="'iep.classSchedule.nextStep.label' | transloco"
    >
      <p>
        {{ texts().what | transloco: { sessions: (left() | iepCount: 'iep.sessionCount') } }}
      </p>
      <!-- One button for every step, so that the focus stays on it when the step becomes another one. -->
      <button
        matButton="filled"
        type="button"
        class="gold"
        [id]="id"
        [appWaits]="saving()"
        (click)="taken.emit(step())"
      >
        {{ texts().button | transloco }}
      </button>
      <!-- An approved week is no longer copied or filled, so an empty one does not offer it. -->
      @if (canApprove() && step() === 'ChooseDays') {
        <button matButton type="button" [appWaits]="saving()" (click)="taken.emit('Approve')">
          {{ 'iep.classSchedule.approve.open' | transloco }}
        </button>
      }
    </section>
  `,
  styles: `
    .next-step {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin-block-end: 16px;
    }
    p {
      flex: 1 1 16rem;
      margin: 0;
    }
    .gold {
      --mat-button-filled-container-color: var(--color-gold);
      --mat-button-filled-label-text-color: var(--color-primary-ink);
    }
  `,
})
export class NextStep {
  readonly step = input.required<ScheduleNextStep>();
  /** How many sessions of the week have no day. */
  readonly left = input.required<number>();
  readonly canApprove = input.required<boolean>();
  readonly saving = input.required<boolean>();
  readonly taken = output<ScheduleNextStep>();

  protected readonly id = NEXT_STEP_ID;
  protected readonly texts = computed(() => TEXTS[this.step()]);
}
