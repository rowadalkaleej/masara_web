import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { localText, TextLangDirective } from '@shared';
import { IepPoint, IepText, MeasurementType } from '../data-access/models';
import { IepTextPipe, isolated } from './iep-ui';

/** The marks do what `<bdi dir="ltr">` does. */
export const leftToRight = (text: string): string => `\u2066${text}\u2069`;

/** The same as the component below, for a text that is put together in code. Call it in an injection context. */
export function measureWords(): (
  value: number,
  type: MeasurementType,
  unit: IepText | null,
) => string {
  const language = inject(LanguageService);
  return (value, type, unit) => {
    if (type === 'Rating') return leftToRight(`${value} / 10`);
    if (type === 'PercentCorrect') return leftToRight(`${value}%`);
    return `${leftToRight(String(value))} ${isolated(localText(language.code(), unit))}`;
  };
}

/** A score, a baseline or a target in its measure: "4 / 10", "80%" or "15 minutes". */
@Component({
  selector: 'app-measure-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, TextLangDirective],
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
          <bdi dir="ltr">{{ value() }}</bdi>&ngsp;<bdi>{{ unit() | iepText }}</bdi>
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
