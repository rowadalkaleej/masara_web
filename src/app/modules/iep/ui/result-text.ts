import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  inject,
  input,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { localText } from '@shared';
import { ResultValues, SessionObjective } from '../data-access/session-models';
import { hasResult, percentOf } from '../data-access/session-values';
import { IEP_STYLES } from './iep-ui';

/** The marks do what `<bdi dir="ltr">` does. */
const leftToRight = (text: string): string => `\u2066${text}\u2069`;

/**
 * A result in the measure of its objective, as scores are written elsewhere: "7 / 10", "7 of 10 · 70%" or "3 times". Without one it was
 * not worked on. Call it in an injection context.
 */
export function resultWords(): (
  value: ResultValues | null | undefined,
  objective: Pick<SessionObjective, 'unit'>,
) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  return (value, { unit }) => {
    if (!value || !hasResult(value)) return transloco.translate('iep.record.notWorkedOn');
    if (value.score !== null) return leftToRight(`${value.score} / 10`);
    if (value.quantity !== null) {
      return `${leftToRight(String(value.quantity))} \u2068${localText(language.code(), unit)}\u2069`;
    }
    const { correct, attempts } = value;
    const share = transloco.translate<string>('iep.record.ofAttempts', { correct, attempts });
    return `${share} · ${leftToRight(`${percentOf(value)}%`)}`;
  };
}

/** `{{ objective.result | iepResult: objective }}` */
@Pipe({ name: 'iepResult', pure: false })
export class IepResultPipe implements PipeTransform {
  private readonly inWords = resultWords();
  transform(
    value: ResultValues | null | undefined,
    objective: Pick<SessionObjective, 'unit'>,
  ): string {
    return this.inWords(value, objective);
  }
}

/** A result with the help given and the note, to read. */
@Component({
  selector: 'app-result-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepResultPipe, TranslocoPipe],
  template: `
    @let v = value();
    <strong>{{ v | iepResult: objective() }}</strong>
    @if (v?.helpGiven; as help) {
      <span
        >{{ 'iep.record.helpGiven' | transloco }}: {{ 'iep.record.help.' + help | transloco }}</span
      >
    }
    @if (v?.note; as note) {
      <p class="text">
        <bdi>{{ note }}</bdi>
      </p>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 4px;
      }
    `,
  ],
})
export class ResultText {
  readonly value = input.required<ResultValues | null | undefined>();
  readonly objective = input.required<Pick<SessionObjective, 'unit'>>();
}
