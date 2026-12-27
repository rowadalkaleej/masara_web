import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { IepPresentLevel, PRESENT_LEVEL_MAX } from '../data-access/models';

/** The four texts, each with where it stands on the present level. */
export const LEVEL_TEXTS = [
  { key: 'strengthsAr', part: 'strengths', lang: 'ar' },
  { key: 'strengthsEn', part: 'strengths', lang: 'en' },
  { key: 'needsAr', part: 'needs', lang: 'ar' },
  { key: 'needsEn', part: 'needs', lang: 'en' },
] as const;

const text = () =>
  new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(PRESENT_LEVEL_MAX),
  });

export const presentLevelForm = () =>
  new FormGroup({ strengthsAr: text(), strengthsEn: text(), needsAr: text(), needsEn: text() });
export type PresentLevelForm = ReturnType<typeof presentLevelForm>;

/** Null for a text that is not there, as the API answers it. */
export function levelTexts(form: PresentLevelForm): Pick<IepPresentLevel, 'strengths' | 'needs'> {
  const { strengthsAr, strengthsEn, needsAr, needsEn } = form.getRawValue();
  const typed = (value: string) => value.trim() || null;
  return {
    strengths: { ar: typed(strengthsAr), en: typed(strengthsEn) },
    needs: { ar: typed(needsAr), en: typed(needsEn) },
  };
}

/** The strengths and the needs in one domain, in both languages. */
@Component({
  selector: 'app-present-level-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <div class="form-grid" [formGroup]="form()">
      @for (t of texts; track t.key) {
        <app-form-field
          [label]="
            ('iep.presentLevel.' + t.part | transloco) +
            ' (' +
            ('definitions.lang.' + t.lang | transloco) +
            ')'
          "
          [for]="t.key + idSuffix()"
          [control]="form().controls[t.key]"
        >
          <mat-form-field>
            <textarea
              matInput
              rows="5"
              [id]="t.key + idSuffix()"
              [formControlName]="t.key"
              [attr.lang]="t.lang"
              dir="auto"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      }
    </div>
  `,
  styles: `
    /* Arabic and English side by side. */
    .form-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    @media (max-width: 760px) {
      .form-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class PresentLevelFields {
  readonly form = input.required<PresentLevelForm>();
  readonly idSuffix = input.required<string>();

  protected readonly texts = LEVEL_TEXTS;
}
