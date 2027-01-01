import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { SessionObjective } from '../data-access/session-models';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';
import { MeasureText } from '../ui/measure-text';

/** What an objective asks for: in a few lines at first, and all of it with its condition and criterion when it is opened. */
@Component({
  selector: 'app-objective-wording',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, MatButton, MeasureText, TranslocoPipe, TextLangDirective],
  template: `
    @let o = objective();
    <h4 [id]="'objective-' + o.objectiveId" tabindex="-1" [class.short]="!isOpen()">
      <bdi>{{ o.performance | iepText }}</bdi>
    </h4>
    <button
      matButton
      type="button"
      [attr.aria-expanded]="isOpen()"
      [attr.aria-describedby]="'objective-' + o.objectiveId"
      (click)="isOpen.set(!isOpen())"
    >
      {{ (isOpen() ? 'iep.record.less' : 'iep.record.all') | transloco }}
    </button>
    @if (isOpen()) {
      <dl class="fields">
        @if (o.condition | iepText; as condition) {
          <dt>{{ 'iep.objectives.condition' | transloco }}</dt>
          <dd>
            <bdi>{{ condition }}</bdi>
          </dd>
        }
        @if (o.criterion | iepText; as criterion) {
          <dt>{{ 'iep.objectives.criterion' | transloco }}</dt>
          <dd>
            <bdi>{{ criterion }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.objectives.target' | transloco }}</dt>
        <dd><app-measure-text [value]="o.target" [type]="o.measurementType" [unit]="o.unit" /></dd>
        @if (o.trials) {
          <dt>{{ 'iep.objectives.trials' | transloco }}</dt>
          <dd>{{ o.trials }}</dd>
        }
      </dl>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        justify-items: start;
      }
      h4 {
        margin: 0;
        font-size: 17px;
        font-weight: 700;
        line-height: 24px;
        overflow-wrap: anywhere;
      }
      .short {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
      }
      button {
        margin-inline-start: -12px;
      }
    `,
  ],
})
export class ObjectiveWording {
  readonly objective = input.required<SessionObjective>();
  protected readonly isOpen = signal(false);
}
