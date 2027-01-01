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
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe, TextLangDirective } from '@shared';
import { Question } from '../data-access/parent-item-models';
import { RatingRange } from '../data-access/section-models';
import { AnswerFields } from '../ui/answer-fields';
import { meaningOf } from '../ui/item-answer';
import { QuestionForm } from './questions-form';

/** One question of the school, answered in the way of its type. "I do not know" is leaving it empty. */
@Component({
  selector: 'app-question-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AnswerFields,
    FormField,
    LocalNamePipe,
    MatButton,
    MatFormField,
    MatInput,
    TextLangDirective,
  ],
  template: `
    @let q = question();
    @let c = form().controls;
    <div [formGroup]="form()">
      <span class="name" [id]="'question-' + q.itemId"
        ><bdi>{{ q | localName }}</bdi></span
      >
      <app-answer-fields
        [item]="q"
        [form]="form()"
        [answers]="answers"
        [fieldId]="'question-' + q.itemId"
        [labelledBy]="'question-' + q.itemId"
        inputmode="decimal"
      />
      @if (q.type === 'Rating') {
        <p class="meaning" aria-live="polite">
          @if (c.rating.value !== null) {
            <bdi dir="ltr">{{ c.rating.value }}</bdi>
            @if (meaning(c.rating.value); as m) {
              · <bdi>{{ m | localName }}</bdi>
            }
          }
        </p>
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
      .meaning {
        margin: 4px 0 0;
      }
      .more {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
      }
      app-answer-fields {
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

  readonly question = input.required<Question>();
  readonly meanings = input.required<readonly RatingRange[]>();
  readonly form = input.required<QuestionForm>();

  protected readonly answers = ['Yes', 'No'] as const;
  /** The guardian asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);

  protected noteShown(): boolean {
    return this.noteOpen() || !!this.form().value.note;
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
