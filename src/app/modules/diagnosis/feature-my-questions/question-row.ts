import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe, localText } from '@shared';
import { Question } from '../data-access/parent-item-models';
import { RatingRange } from '../data-access/section-models';
import { meaningOf } from '../feature-section/item-answer';
import { CHOICE_STYLES } from '../ui/section-ui';
import { QuestionForm } from './questions-form';

/** One question of the school, answered in the way of its type. "I do not know" is leaving it empty. */
@Component({
  selector: 'app-question-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalNamePipe,
    MatButton,
    MatFormField,
    MatInput,
  ],
  template: `
    @let q = question();
    @let c = form().controls;
    <div [formGroup]="form()">
      <span class="name" [id]="'question-' + q.itemId">{{ q | localName }}</span>
      @switch (q.type) {
        @case ('Rating') {
          <div class="choices" role="radiogroup" [attr.aria-labelledby]="'question-' + q.itemId">
            @for (n of ratings; track n) {
              <label>
                <input
                  type="radio"
                  formControlName="rating"
                  [value]="n"
                  [attr.name]="'question-rating-' + q.itemId"
                />
                <span>{{ n }}</span>
              </label>
            }
          </div>
          <p class="meaning" aria-live="polite">
            @if (c.rating.value !== null) {
              <bdi dir="ltr">{{ c.rating.value }}</bdi>
              @if (meaning(c.rating.value); as m) {
                · {{ m | localName }}
              }
            }
          </p>
        }
        @case ('Quantity') {
          <app-form-field
            class="quantity"
            [label]="('diagnosis.sections.items.value' | transloco) + ' (' + unit() + ')'"
            [for]="'question-value-' + q.itemId"
            [control]="c.value"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                step="any"
                inputmode="decimal"
                dir="ltr"
                formControlName="value"
                [id]="'question-value-' + q.itemId"
                [attr.aria-describedby]="'question-' + q.itemId"
              />
            </mat-form-field>
          </app-form-field>
        }
        @case ('YesNo') {
          <div
            class="choices yes-no"
            role="radiogroup"
            [attr.aria-labelledby]="'question-' + q.itemId"
          >
            @for (a of answers; track a) {
              <label>
                <input
                  type="radio"
                  formControlName="answer"
                  [value]="a"
                  [attr.name]="'question-answer-' + q.itemId"
                />
                <span>{{ 'diagnosis.sections.items.answers.' + a | transloco }}</span>
              </label>
            }
          </div>
        }
      }
      <div class="more">
        @let chosen = q.type === 'Rating' ? c.rating : q.type === 'YesNo' ? c.answer : null;
        @if (chosen && chosen.value !== null) {
          <button matButton type="button" (click)="clear(chosen)">
            {{ 'diagnosis.sections.items.clear' | transloco }}
            <span class="cdk-visually-hidden">{{ q | localName }}</span>
          </button>
        }
        @if (!noteShown()) {
          <button matButton type="button" (click)="noteOpen.set(true)">
            {{ 'diagnosis.sections.note.add' | transloco }}
            <span class="cdk-visually-hidden">{{ q | localName }}</span>
          </button>
        }
      </div>
      @if (noteShown()) {
        <app-form-field
          [label]="'diagnosis.sections.note.label' | transloco"
          [for]="'question-note-' + q.itemId"
          [control]="c.note"
        >
          <mat-form-field>
            <textarea
              matInput
              rows="2"
              dir="auto"
              formControlName="note"
              [id]="'question-note-' + q.itemId"
              [attr.aria-describedby]="'question-' + q.itemId"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      }
    </div>
  `,
  styles: [
    CHOICE_STYLES,
    `
      :host {
        display: block;
        padding-block: 16px;
      }
      :host + :host {
        border-block-start: 1px solid var(--color-border);
      }
      .name {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      /* Wide enough for a thumb. */
      .yes-no label {
        flex: 1 1 auto;
        max-inline-size: 12rem;
      }
      .yes-no span {
        block-size: 44px;
        min-inline-size: 5rem;
        padding-inline: 12px;
      }
      .meaning {
        margin: 4px 0 0;
      }
      .more {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
      }
      .quantity {
        display: block;
        max-inline-size: 16rem;
        margin-block-start: 8px;
      }
      mat-form-field {
        inline-size: 100%;
      }
    `,
  ],
})
export class QuestionRow {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly language = inject(LanguageService);

  readonly question = input.required<Question>();
  readonly meanings = input.required<readonly RatingRange[]>();
  readonly form = input.required<QuestionForm>();

  protected readonly answers = ['Yes', 'No'] as const;
  protected readonly ratings = Array.from({ length: 11 }, (_, n) => n);
  /** The guardian asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);

  protected noteShown(): boolean {
    return this.noteOpen() || !!this.form().value.note;
  }

  protected unit(): string {
    return localText(this.language.code(), this.question().unit);
  }

  protected meaning(rating: number): RatingRange | null {
    return meaningOf(this.meanings(), rating);
  }

  protected clear(answer: FormControl): void {
    answer.setValue(null);
    answer.markAsDirty();
    // The button goes away: without this, the focus would go back to the top of the page.
    this.host.querySelector('input')?.focus();
  }
}
