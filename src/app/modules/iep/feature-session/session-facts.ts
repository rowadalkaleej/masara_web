import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective, Sentence } from '@shared';
import { IepSession } from '../data-access/session-models';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';

/** What was planned for a session: its day, who gives it or holds it in their place and, before the start, how long it is. */
@Component({
  selector: 'app-session-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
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
      <dd>
        <bdi>{{ s.provider | iepPerson }}</bdi>
      </dd>
      @if (s.substitute) {
        <dt>{{ 'iep.record.substitute.title' | transloco }}</dt>
        <dd>
          <app-sentence
            [key]="'iep.record.substitute.' + (s.isMine ? 'youHold' : 'holds')"
            [params]="{
              name: (s.substitute | iepPerson | iepIsolated),
              provider: (s.provider | iepPerson | iepIsolated),
            }"
          />&ngsp;
          @if (isReplaced()) {
            <div>{{ 'iep.record.substitute.replaced' | transloco }}</div>
          }
        </dd>
      }
      @if (s.status === 'Planned') {
        <dt>{{ 'iep.record.plannedMinutes' | transloco }}</dt>
        <dd>{{ s.minutes | iepMinutes }}</dd>
      }
    </dl>
  `,
  styles: [IEP_STYLES],
})
export class SessionFacts {
  private readonly auth = inject(AuthService);

  readonly session = input.required<IepSession>();
  /** The reader is the provider, and the substitute does all there is to do now. */
  protected readonly isReplaced = computed(() => {
    const { provider, status, isMine, canStart, canRecord, canChange } = this.session();
    const isToDo = status !== 'Complete' && status !== 'NotHeld';
    return (
      isToDo &&
      !isMine &&
      !(canStart || canRecord || canChange) &&
      provider.id === this.auth.user()?.id
    );
  });
}
