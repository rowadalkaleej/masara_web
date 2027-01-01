import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective } from '@shared';
import { IepEnded } from '../data-access/ending-models';
import { IEP_STYLES, IepPersonPipe } from './iep-ui';

/** How an IEP ended: when, by whom or by itself, whether the next one took its place, and why it was cancelled. */
@Component({
  selector: 'app-end-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepPersonPipe, TextLangDirective],
  template: `
    @let end = ended();
    <dl class="fields">
      <dt>{{ 'iep.ended.at' | transloco }}</dt>
      <dd>
        <bdi>{{ end.at | appDate }}</bdi>
      </dd>
      @if (end.how === 'NextActivated') {
        <dt>{{ 'iep.history.fields.how' | transloco }}</dt>
        <dd>{{ 'iep.ended.how.NextActivated' | transloco }}</dd>
      }
      <dt>{{ 'iep.ended.by' | transloco }}</dt>
      <dd>
        @if (end.by) {
          <bdi>{{ end.by | iepPerson }}</bdi>
        } @else {
          {{ 'iep.ended.byItself' | transloco }}
        }
      </dd>
      @if (end.reason) {
        <dt>{{ 'iep.actions.reason' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ end.reason }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: IEP_STYLES,
})
export class EndFacts {
  readonly ended = input.required<IepEnded>();
}
