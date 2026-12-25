import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe, Tag, localText } from '@shared';
import { RatingRange, SectionItem, YesNoAnswer } from '../data-access/section-models';
import { NoteFields, NoteText } from '../ui/note-fields';
import { AnswerForm } from './section-form';

const ANSWERS: readonly YesNoAnswer[] = ['Yes', 'No', 'NotAssessed'];
/** The keys of the answers in their order, in the digits of either keyboard. */
const ANSWER_KEYS = [
  ['1', '١'],
  ['2', '٢'],
  ['3', '٣'],
];

/**
 * One skill item with its answer and its note. Without a form it shows them. The content is the item's own actions.
 */
@Component({
  selector: 'app-section-item-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    NoteFields,
    NoteText,
    Tag,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @let i = item();
    <div class="head">
      <span class="name" [id]="'item-' + i.id">{{ i | localName }}</span>
      @if (i.isAboveAge) {
        <app-tag>{{ 'diagnosis.sections.items.aboveAge' | transloco }}</app-tag>
      }
      <ng-content />
    </div>
    @if (i.type === 'Quantity') {
      <p class="muted">
        {{ 'diagnosis.sections.items.target' | transloco }}
        <bdi dir="ltr">{{ i.target ?? '—' }}</bdi> {{ unit() }}
        @if (i.direction) {
          · {{ 'diagnosis.sections.items.directions.' + i.direction | transloco }}
        }
      </p>
    }
    @if (form(); as f) {
      <div [formGroup]="f" [class.one-line]="i.type === 'YesNo'">
        @switch (i.type) {
          @case ('Rating') {
            <div class="choices" role="radiogroup" [attr.aria-labelledby]="'item-' + i.id">
              @for (n of ratings; track n) {
                <label>
                  <input
                    type="radio"
                    formControlName="rating"
                    [value]="n"
                    [attr.name]="'rating-' + i.id"
                  />
                  <span>{{ n }}</span>
                </label>
              }
            </div>
            <p class="meaning" aria-live="polite">
              @let rating = f.controls.rating.value;
              @if (rating === null) {
                <span class="muted">{{ 'diagnosis.sections.items.noAnswer' | transloco }}</span>
              } @else {
                <bdi dir="ltr">{{ rating }}</bdi> · {{ meaning(rating) | localName }}
                <button matButton type="button" (click)="clear(f.controls.rating)">
                  {{ 'diagnosis.sections.items.clear' | transloco }}
                  <span class="cdk-visually-hidden">{{ i | localName }}</span>
                </button>
              }
            </p>
          }
          @case ('Quantity') {
            <app-form-field
              class="quantity"
              [label]="('diagnosis.sections.items.value' | transloco) + ' (' + unit() + ')'"
              [for]="'value-' + i.id"
              [control]="f.controls.value"
            >
              <mat-form-field>
                <input
                  matInput
                  type="number"
                  step="any"
                  dir="ltr"
                  formControlName="value"
                  [id]="'value-' + i.id"
                  [attr.aria-describedby]="'item-' + i.id"
                />
              </mat-form-field>
            </app-form-field>
          }
          @case ('YesNo') {
            <div class="choices yes-no" role="radiogroup" [attr.aria-labelledby]="'item-' + i.id">
              @for (a of answers; track a) {
                <label>
                  <input
                    type="radio"
                    formControlName="answer"
                    [value]="a"
                    [attr.name]="'answer-' + i.id"
                    (keydown)="answerByKey($event, f.controls.answer)"
                  />
                  <span>{{ 'diagnosis.sections.items.answers.' + a | transloco }}</span>
                </label>
              }
            </div>
            @if (f.controls.answer.value !== null) {
              <button matButton type="button" (click)="clear(f.controls.answer)">
                {{ 'diagnosis.sections.items.clear' | transloco }}
                <span class="cdk-visually-hidden">{{ i | localName }}</span>
              </button>
            }
          }
        }
        @let notAssessed = f.controls.answer.value === 'NotAssessed';
        @if (noteOpen() || notAssessed || f.value.note) {
          <app-note-fields
            [fieldId]="'note-' + i.id"
            [about]="i | localName"
            [note]="f.controls.note"
            [isInternal]="f.controls.isNoteInternal"
            [required]="notAssessed"
          />
        } @else {
          <button matButton type="button" (click)="noteOpen.set(true)">
            {{ 'diagnosis.sections.note.add' | transloco }}
            <span class="cdk-visually-hidden">{{ i | localName }}</span>
          </button>
        }
      </div>
    } @else {
      <p class="answer">
        @if (i.rating !== null) {
          <bdi dir="ltr">{{ i.rating }}</bdi> · {{ meaning(i.rating) | localName }}
        } @else if (i.value !== null) {
          <bdi dir="ltr">{{ i.value }}</bdi> {{ unit() }}
        } @else if (i.answer !== null) {
          {{ 'diagnosis.sections.items.answers.' + i.answer | transloco }}
        } @else {
          <span class="muted">{{ 'diagnosis.sections.items.noAnswer' | transloco }}</span>
        }
      </p>
      @if (i.note) {
        <app-note-text [note]="i.note" [isInternal]="i.isNoteInternal" />
      }
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block: 12px;
    }
    :host + :host {
      border-block-start: 1px solid var(--color-border);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .name {
      flex: 1 1 12rem;
      min-inline-size: 0;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    p {
      margin: 4px 0;
    }
    /* Numbers go from the start of the line, so 0 is on the right in Arabic. */
    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-block-start: 8px;
    }
    .choices label {
      position: relative;
      cursor: pointer;
    }
    .choices input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .choices span {
      display: grid;
      place-items: center;
      min-inline-size: 40px;
      block-size: 40px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      font-variant-numeric: tabular-nums;
    }
    .choices input:checked + span {
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: #fff;
      font-weight: 700;
    }
    .choices input:focus-visible + span {
      outline: 2px solid var(--color-primary);
      outline-offset: 1px;
    }
    /* Wide enough for a thumb, and three in a line on a phone. */
    .yes-no label {
      flex: 1 1 auto;
    }
    .yes-no span {
      block-size: 44px;
      min-inline-size: 5rem;
      padding-inline: 12px;
    }
    /* The save bar at the bottom of the page must not cover the answer that has the focus. */
    .choices input {
      scroll-margin-block-end: 96px;
    }
    /* A long checklist stays short: the answer and the way to a note share a line. */
    .one-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 8px;
    }
    .one-line app-note-fields {
      flex: 1 1 100%;
      margin-block-start: 8px;
    }
    .meaning {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      min-block-size: 40px;
    }
    .quantity {
      display: block;
      max-inline-size: 16rem;
    }
  `,
})
export class SectionItemRow {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);

  readonly item = input.required<SectionItem>();
  readonly meanings = input.required<readonly RatingRange[]>();
  /** Null for a reader. */
  readonly form = input.required<AnswerForm | null>();
  /** Answered by a key that leads on to the next item. */
  readonly answered = output<void>();

  protected readonly answers = ANSWERS;
  protected readonly ratings = Array.from({ length: 11 }, (_, n) => n);
  /** The user asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);

  protected unit(): string {
    return localText(this.language.code(), this.item().unit);
  }

  protected meaning(rating: number): RatingRange | null {
    return this.meanings().find((m) => m.from <= rating && rating <= m.to) ?? null;
  }

  protected clear(answer: FormControl): void {
    answer.setValue(null);
    answer.markAsDirty();
    // The button goes away: without this, the focus would go back to the top of the page.
    this.host.querySelector('input')?.focus();
  }

  /** One key answers a yes or no item, so that a long checklist needs no other. "Not assessed" goes on to its note. */
  protected answerByKey(event: KeyboardEvent, control: FormControl<YesNoAnswer | null>): void {
    const answer = ANSWERS[ANSWER_KEYS.findIndex((keys) => keys.includes(event.key))];
    if (!answer || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    control.setValue(answer);
    control.markAsDirty();
    if (answer !== 'NotAssessed') {
      this.answered.emit();
      return;
    }
    afterNextRender(() => this.host.querySelector('textarea')?.focus(), {
      injector: this.injector,
    });
  }
}
