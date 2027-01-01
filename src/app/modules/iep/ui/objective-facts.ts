import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag, TextLangDirective } from '@shared';
import { IepObjective } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe, IepTextPipe } from './iep-ui';
import { MeasureText } from './measure-text';

/** Why an objective was stopped, by whom and when. Other rows about where it stands go in it, as `dt` and `dd`. */
@Component({
  selector: 'app-stop-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepPersonPipe, TextLangDirective],
  template: `
    <dl class="fields">
      @if (stop(); as s) {
        <dt>{{ 'iep.objectives.stopReason' | transloco }}</dt>
        <dd>
          <p class="text">
            <bdi>{{ s.reason }}</bdi>
          </p>
          <span class="muted"
            ><bdi>{{ s.by | iepPerson }}</bdi> · <bdi>{{ s.at | appDate }}</bdi></span
          >
        </dd>
      }
      <ng-content />
    </dl>
  `,
  styles: [IEP_STYLES, ':host { display: block; }'],
})
export class StopFacts {
  readonly stop = input.required<IepObjective['stop']>();
}

/**
 * What an objective says wherever it is shown: its condition and criterion, where the student starts and where they have to get.
 * Other rows go in it, as `dt` and `dd`: those with `afterWording` before the baseline, and the rest at the end.
 */
@Component({
  selector: 'app-objective-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepTextPipe, MeasureText, Tag, TextLangDirective],
  template: `
    @let o = objective();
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
      <ng-content select="[afterWording]" />
      <dt>{{ 'iep.objectives.baseline' | transloco }}</dt>
      <dd>
        @if (o.baseline === null) {
          {{ 'iep.objectives.noBaseline' | transloco }}
        } @else {
          <app-measure-text [value]="o.baseline" [type]="o.measurementType" [unit]="o.unit" />
          @if (o.baselineOn) {
            · <bdi>{{ o.baselineOn | appDate }}</bdi>
          }
          @if (o.isBaselineCorrected) {
            <app-tag>{{ 'iep.objectives.baselineCorrected' | transloco }}</app-tag>
          }
        }
      </dd>
      <dt>{{ 'iep.objectives.target' | transloco }}</dt>
      <dd>
        <app-measure-text [value]="o.target" [type]="o.measurementType" [unit]="o.unit" />
        @if (o.direction) {
          · {{ 'iep.directions.' + o.direction | transloco }}
        }
      </dd>
      <ng-content />
    </dl>
  `,
  styles: [IEP_STYLES, ':host { display: block; }'],
})
export class ObjectiveFacts {
  readonly objective = input.required<
    Pick<
      IepObjective,
      | 'condition'
      | 'criterion'
      | 'measurementType'
      | 'unit'
      | 'direction'
      | 'baseline'
      | 'baselineOn'
      | 'target'
    > &
      Partial<Pick<IepObjective, 'isBaselineCorrected'>>
  >();
}
