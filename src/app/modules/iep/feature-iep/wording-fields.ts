import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ObjectiveWording, WORDING_MAX } from '../data-access/models';
import { TextPair, fillPair, pairOf, textPair } from './text-pair';

const PARTS = ['performance', 'condition', 'criterion'] as const;

/** What the student does, in which condition, and how well: each in one language at least. */
export const wordingForm = () =>
  new FormGroup({
    performance: textPair(WORDING_MAX.performance),
    condition: textPair(WORDING_MAX.condition),
    criterion: textPair(WORDING_MAX.criterion),
  });
export type WordingForm = ReturnType<typeof wordingForm>;

export function wordingOf(form: WordingForm): ObjectiveWording {
  const { performance, condition, criterion } = form.controls;
  return {
    performance: pairOf(performance),
    condition: pairOf(condition),
    criterion: pairOf(criterion),
  };
}

/** Shows this wording, but for the texts that were typed in and not saved. */
export function fillWording(form: WordingForm, wording: ObjectiveWording): void {
  for (const part of PARTS) fillPair(form.controls[part], wording[part]);
}

/** The wording of an objective in own words, Arabic and English side by side. */
@Component({
  selector: 'app-wording-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, TextPair],
  template: `
    <p class="muted">{{ 'iep.ownText.languagesHint' | transloco }}</p>
    @for (part of parts; track part) {
      <app-text-pair
        [form]="form().controls[part]"
        [label]="'iep.objectives.' + part | transloco"
        [hint]="'iep.ownText.hints.' + part | transloco"
        [name]="part"
        [idSuffix]="idSuffix()"
        [rows]="part === 'performance' ? 2 : 3"
        [showsMissing]="showsMissing()"
      />
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
      font-size: 13px;
    }
  `,
})
export class WordingFields {
  readonly form = input.required<WordingForm>();
  readonly idSuffix = input.required<string>();
  /** The form was sent: a part that is written in no language says so. */
  readonly showsMissing = input(false);

  protected readonly parts = PARTS;
}
