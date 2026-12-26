import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { ParentAnswer } from '../data-access/parent-item-models';
import { RatingRange, SectionItem, YesNoAnswer } from '../data-access/section-models';
import { AnswerFields } from '../ui/answer-fields';
import { ItemAnswer, ItemTarget, meaningOf } from '../ui/item-answer';
import { NoteFields, NoteText } from '../ui/note-fields';
import { ParentAnswerText } from '../ui/parent-answer';
import { AnswerForm } from './section-form';

const ANSWERS: readonly YesNoAnswer[] = ['Yes', 'No', 'NotAssessed'];
/** The keys of the answers in their order, in the digits of either keyboard. */
const ANSWER_KEYS = [
  ['1', '١'],
  ['2', '٢'],
  ['3', '٣'],
];

/**
 * One skill item with its answer and its note. Without a form it shows them. In a re-diagnosis the earlier result stands
 * above the new one, and never fills it in. The content is the item's own actions.
 */
@Component({
  selector: 'app-section-item-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    AnswerFields,
    ItemAnswer,
    ItemTarget,
    NoteFields,
    NoteText,
    ParentAnswerText,
    Tag,
    MatButton,
  ],
  template: `
    @let i = item();
    <div class="head">
      <span class="name" [id]="'item-' + i.id">{{ i | localName }}</span>
      @if (i.isAboveAge) {
        <app-tag>{{ 'diagnosis.sections.items.aboveAge' | transloco }}</app-tag>
      }
      @if (i.isWeakPoint) {
        <app-tag tone="warning">{{ 'diagnosis.sections.weakPoints.one' | transloco }}</app-tag>
        @if (isAnswerChanged()) {
          <span class="muted">{{ 'diagnosis.sections.checklists.ofLastSave' | transloco }}</span>
        }
      }
      <ng-content />
    </div>
    @if (i.type === 'Quantity') {
      <p class="muted"><app-item-target [item]="i" /></p>
    }
    @if (earlier(); as e) {
      <p class="earlier" [id]="'earlier-' + i.id">
        {{ 'diagnosis.sections.items.earlier' | transloco }} (<bdi>{{ e.date | appDate }}</bdi
        >): <app-item-answer [item]="e" [meanings]="meanings()" />
        @if (e.isWeakPoint) {
          · {{ 'diagnosis.sections.items.earlierWeakPoint' | transloco }}
        }
      </p>
    }
    @if (form(); as f) {
      <div [class.one-line]="i.type === 'YesNo'">
        <app-answer-fields
          [item]="i"
          [form]="f"
          [answers]="answers"
          [fieldId]="i.id"
          [labelledBy]="'item-' + i.id"
          [describedBy]="earlierId()"
          (keydown)="answerByKey($event, f.controls.answer)"
        />
        @if (i.type === 'Rating') {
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
        } @else if (i.type === 'YesNo' && f.controls.answer.value !== null) {
          <button matButton type="button" (click)="clear(f.controls.answer)">
            {{ 'diagnosis.sections.items.clear' | transloco }}
            <span class="cdk-visually-hidden">{{ i | localName }}</span>
          </button>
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
        @if (i.earlier) {
          {{ 'diagnosis.sections.items.now' | transloco }}:
        }
        <app-item-answer [item]="i" [meanings]="meanings()" />
      </p>
      @if (i.note) {
        <app-note-text [note]="i.note" [isInternal]="i.isNoteInternal" />
      }
    }
    @if (parentAnswer(); as a) {
      <app-parent-answer [answer]="a" [unit]="i.unit" [meanings]="meanings()" />
    }
  `,
  styles: [
    `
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
      .earlier {
        color: var(--color-text-secondary);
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
    `,
  ],
})
export class SectionItemRow {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly item = input.required<SectionItem>();
  readonly meanings = input.required<readonly RatingRange[]>();
  /** Null for a reader. */
  readonly form = input.required<AnswerForm | null>();
  /** What the guardian answered, when they were asked. */
  readonly parentAnswer = input<ParentAnswer | null>(null);
  /** Answered by a key that leads on to the next item. */
  readonly answered = output<void>();

  /** The result it had in the diagnosis that this one was copied from. */
  protected readonly earlier = computed(() => {
    const { earlier, unit } = this.item();
    return earlier && { ...earlier, unit };
  });
  /** Read out with the field of the new answer. */
  protected readonly earlierId = computed(() =>
    this.item().earlier ? `earlier-${this.item().id}` : null,
  );
  protected readonly answers = ANSWERS;
  /** The user asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);

  protected meaning(rating: number): RatingRange | null {
    return meaningOf(this.meanings(), rating);
  }

  /** The mark is of the saved answer: the API works it out again with the next save. */
  protected isAnswerChanged(): boolean {
    const answer = this.form()?.controls;
    return !!answer && [answer.rating, answer.value, answer.answer].some((c) => c.dirty);
  }

  protected clear(answer: FormControl): void {
    answer.setValue(null);
    answer.markAsDirty();
    // The button goes away: without this, the focus would go back to the top of the page.
    this.host.querySelector('input')?.focus();
  }

  /** One key answers a yes or no item, so that a long checklist needs no other. "Not assessed" goes on to its note. */
  protected answerByKey(event: KeyboardEvent, control: FormControl<YesNoAnswer | null>): void {
    if (this.item().type !== 'YesNo') return;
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
