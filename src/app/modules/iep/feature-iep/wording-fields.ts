import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { IepText, ObjectiveWording, WORDING_MAX } from '../data-access/models';

const PARTS = ['performance', 'condition', 'criterion'] as const;
const LANGUAGES = ['ar', 'en'] as const;

const pair = (max: number) => {
  const text = () =>
    new FormControl('', { nonNullable: true, validators: Validators.maxLength(max) });
  return new FormGroup({ ar: text(), en: text() }, ({ value }) =>
    value.ar.trim() || value.en.trim() ? null : { required: true },
  );
};

/** What the student does, in which condition, and how well: each in one language at least. */
export const wordingForm = () =>
  new FormGroup({
    performance: pair(WORDING_MAX.performance),
    condition: pair(WORDING_MAX.condition),
    criterion: pair(WORDING_MAX.criterion),
  });
export type WordingForm = ReturnType<typeof wordingForm>;

export function wordingOf(form: WordingForm): ObjectiveWording {
  const text = ({ ar, en }: { ar: string; en: string }): IepText => ({
    ar: ar.trim() || null,
    en: en.trim() || null,
  });
  const { performance, condition, criterion } = form.getRawValue();
  return {
    performance: text(performance),
    condition: text(condition),
    criterion: text(criterion),
  };
}

/** Shows this wording, but for the texts that were typed in and not saved. */
export function fillWording(form: WordingForm, wording: ObjectiveWording): void {
  for (const part of PARTS) {
    for (const lang of LANGUAGES) {
      const control = form.controls[part].controls[lang];
      if (!control.dirty) control.reset(wording[part][lang] ?? '');
    }
  }
}

/** The wording of an objective in own words, Arabic and English side by side. */
@Component({
  selector: 'app-wording-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <p class="muted">{{ 'iep.ownText.languagesHint' | transloco }}</p>
    @for (part of parts; track part) {
      <fieldset>
        <legend>
          {{ 'iep.objectives.' + part | transloco }}
          <span class="required" aria-hidden="true">*</span>
        </legend>
        <p class="muted">{{ 'iep.ownText.hints.' + part | transloco }}</p>
        <div class="form-grid">
          @for (lang of languages; track lang) {
            @let id = part + '-' + lang + '-' + idSuffix();
            <app-form-field
              [label]="'definitions.lang.' + lang | transloco"
              [for]="id"
              [control]="form().controls[part].controls[lang]"
            >
              <mat-form-field>
                <textarea
                  matInput
                  [rows]="part === 'performance' ? 2 : 3"
                  [id]="id"
                  [attr.lang]="lang"
                  [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                  [attr.aria-label]="
                    ('iep.objectives.' + part | transloco) +
                    ' (' +
                    ('definitions.lang.' + lang | transloco) +
                    ')'
                  "
                  [formControl]="form().controls[part].controls[lang]"
                ></textarea>
              </mat-form-field>
            </app-form-field>
          }
        </div>
        @if (showsMissing() && form().controls[part].hasError('required')) {
          <div class="error" role="alert">{{ 'iep.ownText.oneLanguage' | transloco }}</div>
        }
      </fieldset>
    }
  `,
  styles: `
    fieldset {
      margin: 0 0 16px;
      padding: 0;
      border: 0;
      min-inline-size: 0;
    }
    legend {
      padding: 0;
      font-size: 14px;
      font-weight: 700;
    }
    p {
      margin: 0 0 8px;
      font-size: 13px;
    }
    .form-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .required,
    .error {
      color: var(--color-danger);
    }
    .error {
      margin-block-start: 4px;
      font-size: 12px;
      font-weight: 500;
    }
    @media (max-width: 760px) {
      .form-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class WordingFields {
  readonly form = input.required<WordingForm>();
  readonly idSuffix = input.required<string>();
  /** The form was sent: a part that is written in no language says so. */
  readonly showsMissing = input(false);

  protected readonly parts = PARTS;
  protected readonly languages = LANGUAGES;
}
