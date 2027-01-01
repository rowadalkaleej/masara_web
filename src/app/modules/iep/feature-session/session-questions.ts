import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, TextLangDirective } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { RecordEditing } from '../data-access/record-editing';
import type { SessionQuestion } from '../data-access/session-file-models';
import { IepSessionRecord } from '../data-access/session-models';
import { isUnanswered } from '../data-access/session-values';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';

/** The answers go into the record as they are typed, and are saved with it. */
@Component({
  selector: 'app-question-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, IepTextPipe, MatFormField, MatInput],
  template: `
    @for (q of questions(); track q.id) {
      <app-form-field [label]="q.text | iepText" [for]="idOf(q)" [required]="q.isRequired">
        <mat-form-field>
          <textarea
            matInput
            rows="2"
            dir="auto"
            [id]="idOf(q)"
            [attr.maxlength]="max"
            [attr.aria-required]="q.isRequired || null"
            [value]="store.record().answers[q.id]?.text ?? ''"
            (focus)="entered.emit(q)"
            (input)="store.setAnswer(q, $any($event.target).value)"
          ></textarea>
        </mat-form-field>
      </app-form-field>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
    app-form-field {
      overflow-wrap: anywhere;
    }
  `,
})
export class QuestionFields {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(RecordEditing);
  protected readonly max = NOTE_MAX;

  readonly questions = input.required<readonly SessionQuestion[]>();
  /** Tells the fields apart from those of the same questions in another place. */
  readonly place = input.required<'top' | 'below' | 'sheet'>();

  /** Somebody begins to write in this one. */
  readonly entered = output<SessionQuestion>();

  /**
   * On the first one that is required and has no answer.
   *
   * @returns Whether there is one.
   */
  focusUnanswered(): boolean {
    const first = this.questions().find((q) => isUnanswered(this.store.record(), q));
    if (!first) return false;
    this.host.nativeElement.querySelector<HTMLElement>(`[id="${this.idOf(first)}"]`)?.focus();
    return true;
  }

  /** The board of a group has the same questions once for each student. */
  protected idOf({ id }: SessionQuestion): string {
    return `${this.place()}-${this.store.session()?.id}-${id}`;
  }
}

/** How long an answered question stays at the top after its field was left: whoever taps on the board hits what they saw. */
const STAYS_MS = 300;

/** The question that somebody writes in, and where it stands. It stays there while they do. */
export interface WrittenIn {
  id: string;
  place: 'top' | 'below';
}

/**
 * The questions for before the session, on the board. `top`: those that are required and not answered, which leave once they are. `below`:
 * all the others.
 */
@Component({
  selector: 'app-questions-before',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QuestionFields, TranslocoPipe],
  template: `
    @if (shown().length) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.record.questions.BeforeSession' | transloco }}</h2>
        @if (place() === 'top') {
          <p class="muted">{{ 'iep.record.questions.topHint' | transloco }}</p>
        }
        <app-question-fields
          [questions]="shown()"
          [place]="place()"
          (entered)="enter($event)"
          (focusout)="leave()"
        />
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0 0 8px;
    }
  `,
})
export class QuestionsBefore {
  private readonly store = inject(RecordEditing);

  readonly place = input.required<WrittenIn['place']>();
  /** Shared by the two places, so that a question is never in both. */
  readonly writtenIn = model.required<WrittenIn | null>();
  private leaving?: ReturnType<typeof setTimeout>;

  protected readonly shown = computed(() => {
    const written = this.writtenIn();
    const placeOf = (q: SessionQuestion): WrittenIn['place'] => {
      if (written?.id === q.id) return written.place;
      return isUnanswered(this.store.record(), q) ? 'top' : 'below';
    };
    return (this.store.session()?.questions ?? []).filter(
      (q) => q.timing === 'BeforeSession' && placeOf(q) === this.place(),
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.leaving));
  }

  protected enter({ id }: SessionQuestion): void {
    clearTimeout(this.leaving);
    this.writtenIn.set({ id, place: this.place() });
  }

  protected leave(): void {
    clearTimeout(this.leaving);
    const left = this.writtenIn();
    this.leaving = setTimeout(() => {
      if (this.writtenIn() === left) this.writtenIn.set(null);
    }, STAYS_MS);
  }
}

/** The questions of a session to read, by when they are asked, with the answers of one that was started. */
@Component({
  selector: 'app-question-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, TranslocoPipe, TextLangDirective],
  template: `
    @for (part of parts(); track part.timing) {
      <h3>{{ 'iep.record.questions.' + part.timing | transloco }}</h3>
      <ul>
        @for (q of part.questions; track q.id) {
          <li>
            <bdi class="asked">{{ q.text | iepText }}</bdi>
            @if (q.answer) {
              <p class="text">
                <bdi>{{ q.answer }}</bdi>
              </p>
            } @else if (session().status !== 'Planned') {
              <p class="muted">{{ 'iep.record.questions.noAnswer' | transloco }}</p>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      ul {
        display: grid;
        gap: 8px;
        margin: 0 0 12px;
        padding-inline-start: 24px;
      }
      .asked {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class QuestionList {
  readonly session = input.required<IepSessionRecord>();

  protected readonly parts = computed(() =>
    (['BeforeSession', 'DuringOrAfterSession'] as const)
      .map((timing) => ({
        timing,
        questions: this.session().questions.filter((q) => q.timing === timing),
      }))
      .filter(({ questions }) => questions.length > 0),
  );
}
