import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Sentence, LocalPairPipe } from '@shared';
import { ReschedulingItem } from '../data-access/rescheduling-models';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe } from '../ui/iep-ui';

/** Why the day of a session can no longer hold, and since when it waits. */
@Component({
  selector: 'app-rescheduling-reasons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalPairPipe, IepDayPipe, IepIsolatedPipe, TranslocoPipe, Sentence],
  template: `
    @let i = item();
    @for (reason of i.reasons; track reason.code) {
      <span class="reason"
        ><app-sentence
          [key]="'iep.rescheduling.reasons.' + reason.code"
          [params]="{ name: (reason | localPair: 'dayOff' | iepIsolated) }"
      /></span>
    }
    @if (i.waitingSince; as since) {
      <span class="muted">{{
        'iep.rescheduling.since' | transloco: { day: (since | iepDay: 'dayAndMonth' | iepIsolated) }
      }}</span>
    }
  `,
  styles: `
    :host {
      display: grid;
      overflow-wrap: anywhere;
    }
    .reason {
      font-weight: 500;
    }
  `,
})
export class ReschedulingReasons {
  readonly item = input.required<ReschedulingItem>();
}
