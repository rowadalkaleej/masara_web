import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { IepSession } from '../data-access/session-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';

/** What was planned for a session: its day, who gives it and, before the start, how long it is. */
@Component({
  selector: 'app-session-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepMinutesPipe, IepPersonPipe, TranslocoPipe],
  template: `
    @let s = session();
    <dl class="fields">
      <dt>{{ 'iep.sessions.plannedDate' | transloco }}</dt>
      <dd>
        @if (s.plannedDate) {
          <bdi>{{ s.plannedDate | appDate }}</bdi>
        } @else {
          {{ 'iep.sessions.noDay' | transloco }}
        }
      </dd>
      <dt>{{ 'iep.services.provider' | transloco }}</dt>
      <dd>{{ s.provider | iepPerson }}</dd>
      @if (s.status === 'Planned') {
        <dt>{{ 'iep.record.plannedMinutes' | transloco }}</dt>
        <dd>{{ s.minutes | iepMinutes }}</dd>
      }
    </dl>
  `,
  styles: [IEP_STYLES],
})
export class SessionFacts {
  readonly session = input.required<IepSession>();
}
