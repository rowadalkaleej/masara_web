import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, localText } from '@shared';
import { SectionItem, YesNoAnswer } from '../data-access/section-models';
import { CHOICE_STYLES } from './section-ui';

/** The field that answers a skill item in the way of its type: 0 to 10, a quantity, or one of the `answers`. */
@Component({
  selector: 'app-answer-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    <div [formGroup]="form()">
      @switch (item().type) {
        @case ('Rating') {
          <div
            class="choices"
            role="radiogroup"
            [attr.aria-labelledby]="labelledBy()"
            [attr.aria-describedby]="describedBy()"
          >
            @for (n of ratings; track n) {
              <label>
                <input
                  type="radio"
                  formControlName="rating"
                  [value]="n"
                  [attr.name]="'rating-' + fieldId()"
                />
                <span>{{ n }}</span>
              </label>
            }
          </div>
        }
        @case ('Quantity') {
          <app-form-field
            class="quantity"
            [label]="('diagnosis.sections.items.value' | transloco) + ' (' + unit() + ')'"
            [for]="'value-' + fieldId()"
            [control]="form().controls['value']"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                step="any"
                dir="ltr"
                formControlName="value"
                [attr.inputmode]="inputmode()"
                [id]="'value-' + fieldId()"
                [attr.aria-describedby]="
                  describedBy() ? labelledBy() + ' ' + describedBy() : labelledBy()
                "
              />
            </mat-form-field>
          </app-form-field>
        }
        @case ('YesNo') {
          <div
            class="choices yes-no"
            role="radiogroup"
            [attr.aria-labelledby]="labelledBy()"
            [attr.aria-describedby]="describedBy()"
          >
            @for (a of answers(); track a) {
              <label>
                <input
                  type="radio"
                  formControlName="answer"
                  [value]="a"
                  [attr.name]="'answer-' + fieldId()"
                />
                <span>{{ 'diagnosis.sections.items.answers.' + a | transloco }}</span>
              </label>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [
    CHOICE_STYLES,
    `
      :host {
        display: block;
      }
      /* Wide enough for a thumb, and three in a line on a phone. */
      .yes-no label {
        flex: 1 1 auto;
        max-inline-size: 12rem;
      }
      .yes-no span {
        block-size: 44px;
        min-inline-size: 5rem;
        padding-inline: 12px;
      }
      /* The save bar at the bottom of the section page must not cover the answer that has the focus. */
      .choices input {
        scroll-margin-block-end: 96px;
      }
      .quantity {
        display: block;
        max-inline-size: 16rem;
      }
      mat-form-field {
        inline-size: 100%;
      }
    `,
  ],
})
export class AnswerFields {
  private readonly language = inject(LanguageService);

  readonly item = input.required<Pick<SectionItem, 'type' | 'unit'>>();
  /** With the controls `rating`, `value` and `answer`. */
  readonly form = input.required<FormGroup>();
  readonly answers = input.required<readonly YesNoAnswer[]>();
  /** Ends the ids and names of the fields, and keeps those of the items on one page apart. */
  readonly fieldId = input.required<string>();
  /** The id of the element with the item's name. */
  readonly labelledBy = input.required<string>();
  /** The id of what is read out with the field. */
  readonly describedBy = input<string | null>(null);
  /** The keys a phone offers for a quantity. */
  readonly inputmode = input<string | null>(null);

  protected readonly ratings = Array.from({ length: 11 }, (_, n) => n);
  protected readonly unit = computed(() => localText(this.language.code(), this.item().unit));
}
