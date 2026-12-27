import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IepPoint, IepText, MeasurementType } from '../data-access/models';
import { IepTextPipe } from './iep-ui';

/** A score, a baseline or a target in its measure: "4 / 10", "80%" or "15 minutes". */
@Component({
  selector: 'app-measure-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe],
  template: `
    @if (value() === null) {
      —
    } @else {
      @switch (type()) {
        @case ('Rating') {
          <bdi dir="ltr">{{ value() }} / 10</bdi>
        }
        @case ('PercentCorrect') {
          <bdi dir="ltr">{{ value() }}%</bdi>
        }
        @default {
          <bdi dir="ltr">{{ value() }}</bdi> {{ unit() | iepText }}
        }
      }
    }
  `,
})
export class MeasureText {
  readonly value = input.required<number | null>();
  readonly type = input.required<MeasurementType | IepPoint['type']>();
  readonly unit = input<IepText | null>(null);
}
