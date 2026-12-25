import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe, localText } from '@shared';
import { RatingRange, SectionItem } from '../data-access/section-models';
import { NoteFields, NoteText } from '../ui/note-fields';
import { AnswerForm } from './section-form';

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
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @let i = item();
    <div class="head">
      <span class="name" [id]="'item-' + i.id">{{ i | localName }}</span>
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
      <ng-container [formGroup]="f">
        @switch (i.type) {
          @case ('Rating') {
            <div class="rating" role="radiogroup" [attr.aria-labelledby]="'item-' + i.id">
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
                <button matButton type="button" (click)="clear(f)">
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
            <p class="muted">{{ 'diagnosis.sections.items.yesNo' | transloco }}</p>
          }
        }
        @if (noteOpen() || f.value.note) {
          <app-note-fields
            [fieldId]="'note-' + i.id"
            [about]="i | localName"
            [note]="f.controls.note"
            [isInternal]="f.controls.isNoteInternal"
          />
        } @else {
          <button matButton type="button" (click)="noteOpen.set(true)">
            {{ 'diagnosis.sections.note.add' | transloco }}
            <span class="cdk-visually-hidden">{{ i | localName }}</span>
          </button>
        }
      </ng-container>
    } @else {
      <p class="answer">
        @if (i.rating !== null) {
          <bdi dir="ltr">{{ i.rating }}</bdi> · {{ meaning(i.rating) | localName }}
        } @else if (i.value !== null) {
          <bdi dir="ltr">{{ i.value }}</bdi> {{ unit() }}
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
    .rating {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-block-start: 8px;
    }
    .rating label {
      position: relative;
      cursor: pointer;
    }
    .rating input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .rating span {
      display: grid;
      place-items: center;
      min-inline-size: 40px;
      block-size: 40px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      font-variant-numeric: tabular-nums;
    }
    .rating input:checked + span {
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: #fff;
      font-weight: 700;
    }
    .rating input:focus-visible + span {
      outline: 2px solid var(--color-primary);
      outline-offset: 1px;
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
  private readonly language = inject(LanguageService);

  readonly item = input.required<SectionItem>();
  readonly meanings = input.required<readonly RatingRange[]>();
  /** Null for a reader. */
  readonly form = input.required<AnswerForm | null>();

  protected readonly ratings = Array.from({ length: 11 }, (_, n) => n);
  /** The user asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);

  protected unit(): string {
    return localText(this.language.code(), this.item().unit);
  }

  protected meaning(rating: number): RatingRange | null {
    return this.meanings().find((m) => m.from <= rating && rating <= m.to) ?? null;
  }

  protected clear(form: AnswerForm): void {
    form.controls.rating.setValue(null);
    form.controls.rating.markAsDirty();
  }
}
