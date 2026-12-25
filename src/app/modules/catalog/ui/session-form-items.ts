import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, Translate, listText } from '@shared';
import { errorRow } from './subtypes';

/** When a question is shown, as the API names it. */
export const QUESTION_TIMINGS = ['BeforeSession', 'DuringOrAfterSession'] as const;
/** The kinds of file a required attachment can ask for. */
export const FILE_KINDS = ['Audio', 'Video', 'Photo', 'ReportFile'] as const;

/** The API's limits. The messages (`catalog.sessionForms.*Full`, `catalog.errors.session_forms.*`) name them too. */
const MAX_QUESTIONS = 100;
const MAX_ATTACHMENTS = 20;
const MAX_TEXT = 2000;

/** The API gives an item its id. Without one it is new, so an item that has one must be sent back with it. */
export interface SessionQuestion {
  id?: string;
  text: { ar: string; en: string };
  timing: (typeof QUESTION_TIMINGS)[number] | null;
  required: boolean;
}

export interface SessionAttachment {
  id?: string;
  fileKind: (typeof FILE_KINDS)[number];
}

/** The first question at fault, as the API would report it, or null when there is none. */
function questionsError(questions: readonly SessionQuestion[]): ValidationErrors | null {
  for (const [i, { text, timing }] of questions.entries()) {
    const code =
      !text.ar.trim() || !text.en.trim() || !timing
        ? 'question_incomplete'
        : Math.max(text.ar.length, text.en.length) > MAX_TEXT
          ? 'question_too_long'
          : null;
    if (code) {
      return {
        api: {
          field: `attributes.questions[${i}]`,
          code: `catalog.errors.session_forms.${code}`,
          args: { n: i + 1 },
        },
      };
    }
  }
  return null;
}

/** Keeps the direction of a text to itself between texts of the other direction. */
const isolate = (text: string) => `\u2068${text}\u2069`;

/** The questions on one line, for the history. */
export function questionsText(value: unknown, t: Translate, language: string): string {
  const questions = (value as SessionQuestion[]).map(({ text, timing, required }, i) => {
    const marks = [t(`catalog.values.questionTimings.${timing}`)];
    if (required) marks.push(t('catalog.sessionForms.required'));
    return `${i + 1}. ${isolate(text.ar)} / ${isolate(text.en)} (${listText(marks, language)})`;
  });
  return listText(questions, language);
}

export function attachmentsText(value: unknown, t: Translate, language: string): string {
  return listText(
    (value as SessionAttachment[]).map((a) => t(`catalog.values.fileKinds.${a.fileKind}`)),
    language,
  );
}

/** The editor of a list kept inside a session form. Its control always holds the whole list, empty or not. */
@Directive()
abstract class ItemsField<T> implements OnInit {
  readonly control = input.required<AbstractControl>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly field = input<unknown>();
  readonly form = input<unknown>();

  protected readonly rows = signal<readonly T[]>([]);
  protected readonly invalidRow = signal<number | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  /** What this editor last wrote, to tell its own changes from a value loaded by the form. */
  private written: unknown = null;

  ngOnInit(): void {
    const control = this.control();
    this.rows.set(control.value ?? []);
    control.setValidators(() => this.check(control.value ?? []));
    control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      if (value !== this.written) this.rows.set(value ?? []);
    });
    control.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.invalidRow.set(errorRow(control.errors?.['api']?.field)));
  }

  protected abstract check(rows: readonly T[]): ValidationErrors | null;

  /** The row as it is sent. */
  protected clean(row: T): T {
    return row;
  }

  protected add(row: T): void {
    this.change([...this.rows(), row]);
  }

  protected remove(index: number): void {
    this.change(this.rows().filter((_, i) => i !== index));
  }

  protected change(rows: readonly T[]): void {
    this.rows.set(rows);
    const written = rows.map((row) => this.clean(row));
    this.written = written;
    const control = this.control();
    control.markAsDirty();
    control.setValue(written);
  }
}

/**
 * The questions of a session form: a text in both languages, a timing and a required mark each; added, edited, moved
 * and removed. The form field around it shows the message; the question at fault is marked here.
 */
@Component({
  selector: 'app-session-questions-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatButton,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  template: `
    @for (q of rows(); track $index; let i = $index; let last = $last) {
      @let id = 'attr-questions-' + i;
      @let name = 'catalog.sessionForms.question' | transloco: { n: i + 1 };
      <div
        class="question"
        role="group"
        [attr.aria-label]="name"
        [class.invalid]="invalidRow() === i"
      >
        <div class="head">
          <strong>{{ name }}</strong>
          <span>
            <button
              matIconButton
              type="button"
              [disabled]="i === 0"
              (click)="move(i, -1)"
              [attr.aria-label]="('definitions.order.up' | transloco) + ' · ' + name"
            >
              <mat-icon svgIcon="arrow_upward" />
            </button>
            <button
              matIconButton
              type="button"
              [disabled]="last"
              (click)="move(i, 1)"
              [attr.aria-label]="('definitions.order.down' | transloco) + ' · ' + name"
            >
              <mat-icon svgIcon="arrow_downward" />
            </button>
            <button
              matIconButton
              type="button"
              (click)="remove(i)"
              [attr.aria-label]="('common.remove' | transloco) + ' · ' + name"
            >
              <mat-icon svgIcon="delete" />
            </button>
          </span>
        </div>
        <div class="pair">
          <mat-form-field>
            <textarea
              matInput
              [id]="id + '-ar'"
              [value]="q.text.ar"
              (input)="setText(i, 'ar', $any($event.target).value)"
              rows="2"
              dir="rtl"
              lang="ar"
              [attr.aria-label]="name + ' · ' + ('definitions.lang.ar' | transloco)"
              [attr.aria-invalid]="invalidRow() === i"
              [placeholder]="'definitions.lang.ar' | transloco"
            ></textarea>
          </mat-form-field>
          <mat-form-field>
            <textarea
              matInput
              [id]="id + '-en'"
              [value]="q.text.en"
              (input)="setText(i, 'en', $any($event.target).value)"
              rows="2"
              dir="ltr"
              lang="en"
              [attr.aria-label]="name + ' · ' + ('definitions.lang.en' | transloco)"
              [attr.aria-invalid]="invalidRow() === i"
              [placeholder]="'definitions.lang.en' | transloco"
            ></textarea>
          </mat-form-field>
          <mat-form-field>
            <mat-select
              [id]="id + '-timing'"
              [value]="q.timing"
              (selectionChange)="set(i, { timing: $event.value })"
              [aria-label]="name + ' · ' + ('catalog.sessionForms.timing' | transloco)"
              [placeholder]="'catalog.sessionForms.timing' | transloco"
            >
              @for (t of timings; track t) {
                <mat-option [value]="t">{{
                  'catalog.values.questionTimings.' + t | transloco
                }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-checkbox
            [id]="id + '-required'"
            [checked]="q.required"
            (change)="set(i, { required: $event.checked })"
            >{{ 'catalog.sessionForms.required' | transloco }}</mat-checkbox
          >
        </div>
      </div>
    }
    @if (rows().length < max) {
      <button matButton type="button" class="add-question" (click)="add(empty)">
        <mat-icon svgIcon="add" /> {{ 'catalog.sessionForms.addQuestion' | transloco }}
      </button>
    } @else {
      <p class="muted">{{ 'catalog.sessionForms.questionsFull' | transloco }}</p>
    }
  `,
  styles: `
    .question {
      padding-block: 8px 12px;
      border-block-end: 1px solid var(--color-border);
    }
    .invalid .head {
      color: var(--color-danger);
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    @media (max-width: 768px) {
      .pair {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class SessionQuestionsField extends ItemsField<SessionQuestion> {
  protected readonly timings = QUESTION_TIMINGS;
  protected readonly max = MAX_QUESTIONS;
  protected readonly empty: SessionQuestion = {
    text: { ar: '', en: '' },
    timing: null,
    required: false,
  };

  protected override check(rows: readonly SessionQuestion[]): ValidationErrors | null {
    return questionsError(rows);
  }

  protected override clean(row: SessionQuestion): SessionQuestion {
    return { ...row, text: { ar: row.text.ar.trim(), en: row.text.en.trim() } };
  }

  protected set(index: number, part: Partial<SessionQuestion>): void {
    this.change(this.rows().map((q, i) => (i === index ? { ...q, ...part } : q)));
  }

  protected setText(index: number, lang: 'ar' | 'en', value: string): void {
    this.set(index, { text: { ...this.rows()[index].text, [lang]: value } });
  }

  protected move(index: number, delta: number): void {
    const next = [...this.rows()];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    this.change(next);
  }
}

/** The required attachments of a session form. Each is only a kind of file, so one is added by choosing its kind. */
@Component({
  selector: 'app-session-attachments-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIconButton, MatIcon],
  template: `
    @if (rows().length) {
      <ul>
        @for (a of rows(); track $index; let i = $index) {
          @let name = 'catalog.values.fileKinds.' + a.fileKind | transloco;
          <li class="attachment">
            {{ name }}
            <button
              matIconButton
              type="button"
              (click)="remove(i)"
              [attr.aria-label]="('common.remove' | transloco) + ' ' + (i + 1) + ' · ' + name"
            >
              <mat-icon svgIcon="delete" />
            </button>
          </li>
        }
      </ul>
    }
    @if (rows().length < max) {
      <div role="group" [attr.aria-label]="'catalog.sessionForms.addAttachment' | transloco">
        @for (kind of kinds; track kind) {
          <button matButton type="button" class="add-attachment" (click)="add({ fileKind: kind })">
            <mat-icon svgIcon="add" /> {{ 'catalog.values.fileKinds.' + kind | transloco }}
          </button>
        }
      </div>
    } @else {
      <p class="muted">{{ 'catalog.sessionForms.attachmentsFull' | transloco }}</p>
    }
  `,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      max-inline-size: 24rem;
      border-block-end: 1px solid var(--color-border-strong);
    }
  `,
})
export class SessionAttachmentsField extends ItemsField<SessionAttachment> {
  protected readonly kinds = FILE_KINDS;
  protected readonly max = MAX_ATTACHMENTS;

  /** Nothing to complete: a row starts with its kind. */
  protected override check(): null {
    return null;
  }
}

/** The questions of a session form on its page, in the order they are asked. */
@Component({
  selector: 'app-session-questions-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, Tag],
  template: `
    <ol>
      @for (q of value() ?? []; track q.id) {
        <li>
          <p lang="ar" dir="rtl">{{ q.text.ar }}</p>
          <p lang="en" dir="ltr">{{ q.text.en }}</p>
          <app-tag>{{ 'catalog.values.questionTimings.' + q.timing | transloco }}</app-tag>
          @if (q.required) {
            <app-tag tone="primary">{{ 'catalog.sessionForms.required' | transloco }}</app-tag>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    ol {
      margin: 0;
      padding-inline-start: 1.25rem;
    }
    li {
      margin-block-end: 12px;
    }
    p {
      margin: 0 0 4px;
    }
    app-tag {
      margin-inline-end: 8px;
    }
  `,
})
export class SessionQuestionsView {
  readonly value = input<SessionQuestion[] | null>(null);
}

/** The required attachments of a session form on its page. */
@Component({
  selector: 'app-session-attachments-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <ul>
      @for (a of value() ?? []; track a.id) {
        <li>{{ 'catalog.values.fileKinds.' + a.fileKind | transloco }}</li>
      }
    </ul>
  `,
  styles: `
    ul {
      margin: 0;
      padding-inline-start: 1.25rem;
    }
  `,
})
export class SessionAttachmentsView {
  readonly value = input<SessionAttachment[] | null>(null);
}
