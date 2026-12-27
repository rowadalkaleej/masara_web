import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { IepText } from '../data-access/models';

const LANGUAGES = ['ar', 'en'] as const;

/** A text in Arabic, in English or in both. */
export const textPair = (max: number) => {
  const text = () =>
    new FormControl('', { nonNullable: true, validators: Validators.maxLength(max) });
  return new FormGroup({ ar: text(), en: text() }, ({ value }) =>
    value.ar.trim() || value.en.trim() ? null : { required: true },
  );
};
export type TextPairForm = ReturnType<typeof textPair>;

export function pairOf(form: TextPairForm): IepText {
  const { ar, en } = form.getRawValue();
  return { ar: ar.trim() || null, en: en.trim() || null };
}

/** Shows this text, but for what was typed in and not saved. */
export function fillPair(form: TextPairForm, text: IepText): void {
  for (const lang of LANGUAGES) {
    const control = form.controls[lang];
    if (!control.dirty) control.reset(text[lang] ?? '');
  }
}

/** The fields of such a text, Arabic and English side by side. */
@Component({
  selector: 'app-text-pair',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <fieldset>
      <legend>
        {{ label() }}
        <span class="required" aria-hidden="true">*</span>
      </legend>
      <p class="muted">{{ hint() }}</p>
      <div class="form-grid">
        @for (lang of languages; track lang) {
          @let id = name() + '-' + lang + '-' + idSuffix();
          <app-form-field
            [label]="'definitions.lang.' + lang | transloco"
            [for]="id"
            [control]="form().controls[lang]"
          >
            <mat-form-field>
              <textarea
                matInput
                [rows]="rows()"
                [id]="id"
                [attr.lang]="lang"
                [attr.dir]="lang === 'ar' ? 'rtl' : 'ltr'"
                [attr.aria-label]="label() + ' (' + ('definitions.lang.' + lang | transloco) + ')'"
                [formControl]="form().controls[lang]"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        }
      </div>
      @if (showsMissing() && form().hasError('required')) {
        <div class="error" role="alert">{{ 'iep.ownText.oneLanguage' | transloco }}</div>
      }
    </fieldset>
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
export class TextPair {
  readonly form = input.required<TextPairForm>();
  readonly label = input.required<string>();
  readonly hint = input.required<string>();
  /** The start of the ids of its fields, before the language. */
  readonly name = input.required<string>();
  readonly idSuffix = input.required<string>();
  readonly rows = input(3);
  /** The form was sent: a text that is written in no language says so. */
  readonly showsMissing = input(false);

  protected readonly languages = LANGUAGES;
}
