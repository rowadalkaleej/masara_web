import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, Tag, TextLangDirective } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { RecordEditing } from '../data-access/record-editing';
import { HELP_GIVEN, HelpGiven, SessionObjective } from '../data-access/session-models';
import { hasResult, isOver } from '../data-access/session-values';
import { FormInPlace } from '../feature-iep/form-in-place';
import { HIGHEST } from '../feature-iep/objective-values-form';
import { IepTextPipe } from '../ui/iep-ui';
import { IepResultPipe } from '../ui/result-text';
import { ObjectiveWording } from './objective-wording';
import { RefusedResultText } from './refused-result';
import { TypedResult } from './typed-result';

/** The scores by the help that the student needed. */
const SCORES = [
  { key: 'notShown', scores: [0] },
  { key: 'fullHelp', scores: [1, 2, 3] },
  { key: 'partialHelp', scores: [4, 5, 6] },
  { key: 'mostlyIndependent', scores: [7, 8, 9] },
  { key: 'mastered', scores: [10] },
] as const;

/** An objective on the board that the person records: one tap for a score, one more, a correct answer or a wrong one. */
@Component({
  selector: 'app-objective-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepResultPipe,
    IepTextPipe,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    ObjectiveWording,
    RefusedResultText,
    Tag,
    TypedResult,
    TextLangDirective,
  ],
  template: `
    @let o = objective();
    @let id = o.objectiveId;
    @let v = value();
    @if (isOver(o)) {
      <!-- In a Complete session a result that it has can still be corrected. -->
      <app-tag>{{ 'iep.record.states.' + o.status | transloco }}</app-tag>
    }
    @if (o.isFollowUpCheck) {
      <p class="check">
        <strong>{{ 'iep.record.followUpCheck.question' | transloco }}</strong>
        <span class="hint">{{ 'iep.record.followUpCheck.notCounted' | transloco }}</span>
      </p>
    }
    <app-objective-wording [objective]="o" />
    <app-refused-result [objectiveId]="id" />
    <p class="result" [id]="'result-' + id" [class.none]="!isRecorded()">
      {{ v | iepResult: o }}
    </p>
    @switch (o.measurementType) {
      @case ('Rating') {
        <div class="scores">
          @for (group of groups; track group.key) {
            <div role="group" [attr.aria-labelledby]="group.key + '-' + id">
              <span class="label" [id]="group.key + '-' + id">{{
                'iep.record.scores.' + group.key | transloco
              }}</span>
              <div class="row">
                @for (score of group.scores; track score) {
                  <button
                    class="choice score"
                    type="button"
                    [attr.aria-pressed]="v?.score === score"
                    [attr.aria-describedby]="'objective-' + id"
                    (click)="store.tap(id, { score })"
                  >
                    {{ score }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }
      @case ('Quantity') {
        <button
          class="tap more"
          type="button"
          [attr.aria-describedby]="'objective-' + id + ' result-' + id"
          (click)="addOne()"
        >
          <span
            ><bdi dir="ltr">+1</bdi>&ngsp;<bdi>{{ o.unit | iepText }}</bdi></span
          >
        </button>
      }
      @default {
        <div class="answers">
          <button
            class="tap correct"
            type="button"
            [attr.aria-describedby]="'objective-' + id + ' result-' + id"
            (click)="answer(true)"
          >
            <mat-icon svgIcon="check" aria-hidden="true" />
            {{ 'iep.record.correct' | transloco }}
          </button>
          <button
            class="tap wrong"
            type="button"
            [attr.aria-describedby]="'objective-' + id + ' result-' + id"
            (click)="answer(false)"
          >
            <mat-icon svgIcon="close" aria-hidden="true" />
            {{ 'iep.record.wrong' | transloco }}
          </button>
        </div>
      }
    }
    @if (typing.opened()) {
      <app-typed-result class="form" [objective]="o" (closed)="typing.close()" />
    }
    <div class="row">
      @if (o.measurementType !== 'Rating' && !typing.opened()) {
        <button
          #typeIt
          matButton
          type="button"
          [attr.aria-describedby]="'objective-' + id"
          (click)="typing.open('numbers')"
        >
          {{
            (o.measurementType === 'Quantity' ? 'iep.record.typeNumber' : 'iep.record.typeNumbers')
              | transloco
          }}
        </button>
      }
      <button
        #noteButton
        matButton
        type="button"
        [attr.aria-expanded]="isNoteOpen()"
        [attr.aria-describedby]="'objective-' + id"
        (click)="isNoteOpen.set(!isNoteOpen())"
      >
        {{ (canHaveHelp() ? 'iep.record.helpAndNote' : 'iep.record.note') | transloco }}
        @if (v?.note || v?.helpGiven) {
          <mat-icon iconPositionEnd svgIcon="check" aria-hidden="true" />
        }
        @if (v?.note || v?.helpGiven) {
          <span class="cdk-visually-hidden">{{ 'iep.record.isWritten' | transloco }}</span>
        }
      </button>
      @if (v) {
        <button
          matButton
          type="button"
          [attr.aria-describedby]="'objective-' + id"
          (click)="clear()"
        >
          {{ 'common.clear' | transloco }}
        </button>
      }
    </div>
    @if (isNoteOpen()) {
      <div class="more-of-it">
        @if (!isRecorded()) {
          <p class="hint" [class.lost]="!!v">
            {{ (v ? 'iep.record.noteWaits' : 'iep.record.resultFirst') | transloco }}
          </p>
        }
        @if (v) {
          @if (canHaveHelp()) {
            <div role="group" [attr.aria-labelledby]="'help-' + id">
              <span class="label" [id]="'help-' + id">{{
                'iep.record.helpOptional' | transloco
              }}</span>
              <div class="row">
                @for (help of helps; track help) {
                  <button
                    class="choice"
                    type="button"
                    [attr.aria-pressed]="v.helpGiven === help"
                    (click)="giveHelp(help)"
                  >
                    {{ 'iep.record.help.' + help | transloco }}
                  </button>
                }
              </div>
            </div>
          }
          <app-form-field
            [label]="'iep.record.noteOptional' | transloco"
            [for]="'note-' + id"
            [control]="note"
          >
            <mat-form-field>
              <textarea
                matInput
                rows="2"
                dir="auto"
                [id]="'note-' + id"
                [attr.maxlength]="noteMax"
                [formControl]="note"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      gap: 8px;
    }
    p {
      margin: 0;
    }
    .check {
      display: grid;
    }
    .result {
      font-size: 30px;
      font-weight: 700;
      line-height: 34px;
      color: var(--color-primary-ink);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .result.none {
      font-size: 14px;
      font-weight: 400;
      line-height: 21px;
      color: var(--color-text-muted);
    }
    .label {
      display: block;
      margin-block-end: 4px;
      font-size: 13px;
      color: var(--color-text-secondary);
    }
    .row,
    .scores {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .scores {
      align-items: flex-end;
      gap: 8px 12px;
    }
    .answers {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .choice,
    .tap {
      font: inherit;
      cursor: pointer;
      /* Two quick taps are two taps, and no zoom. */
      touch-action: manipulation;
    }
    .choice {
      min-inline-size: 44px;
      min-block-size: 44px;
      padding-inline: 12px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
    }
    .score {
      padding-inline: 0;
      font-size: 17px;
      font-variant-numeric: tabular-nums;
    }
    .choice[aria-pressed='true'] {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: #fff;
    }
    .tap {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-block-size: 72px;
      padding: 8px;
      border: 0;
      border-radius: var(--radius-md);
      background: var(--color-primary);
      font-size: 17px;
      font-weight: 700;
      color: #fff;
      overflow-wrap: anywhere;
    }
    .wrong {
      border: 2px solid var(--color-primary);
      background: var(--color-surface);
      color: var(--color-primary);
    }
    .more-of-it {
      display: grid;
      gap: 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .hint {
      color: var(--color-text-muted);
    }
    .hint.lost {
      font-weight: 700;
      color: var(--color-text);
    }
  `,
})
export class ObjectiveCard {
  protected readonly store = inject(RecordEditing);

  readonly objective = input.required<SessionObjective>();

  private readonly typeIt = viewChild('typeIt', { read: ElementRef<HTMLElement> });
  private readonly noteButton = viewChild.required('noteButton', { read: ElementRef<HTMLElement> });
  protected readonly typing = new FormInPlace<'numbers'>(() =>
    this.typeIt()?.nativeElement.focus(),
  );

  protected readonly isOver = isOver;
  protected readonly groups = SCORES;
  protected readonly helps = HELP_GIVEN;
  protected readonly noteMax = NOTE_MAX;
  protected readonly note = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(NOTE_MAX),
  });
  protected readonly isNoteOpen = signal(false);
  protected readonly value = computed(
    () => this.store.record().results[this.objective().objectiveId],
  );
  protected readonly isRecorded = computed(() => hasResult(this.value()));
  protected readonly canHaveHelp = computed(() => this.objective().measurementType !== 'Rating');

  constructor() {
    this.note.valueChanges.pipe(takeUntilDestroyed()).subscribe((note) => {
      this.store.setNote(this.objective().objectiveId, note);
    });
    effect(() => {
      const note = this.value()?.note ?? '';
      untracked(() => {
        if (this.note.value !== note) this.note.setValue(note, { emitEvent: false });
      });
    });
  }

  protected addOne(): void {
    // 1.1 and 1 are 2.1, and not a little more.
    const sum = Math.round(((this.value()?.quantity ?? 0) + 1) * 1e6) / 1e6;
    if (sum > HIGHEST.Quantity) return;
    this.store.tap(this.objective().objectiveId, { quantity: sum });
  }

  protected answer(isCorrect: boolean): void {
    const { correct, attempts } = this.value() ?? {};
    this.store.tap(this.objective().objectiveId, {
      correct: (correct ?? 0) + Number(isCorrect),
      attempts: (attempts ?? 0) + 1,
    });
  }

  /** The same one once more takes it away. */
  protected giveHelp(help: HelpGiven): void {
    const helpGiven = this.value()?.helpGiven === help ? null : help;
    this.store.tap(this.objective().objectiveId, { helpGiven });
  }

  /** The button goes with the result, and the focus would go with it. */
  protected clear(): void {
    this.store.clear(this.objective().objectiveId);
    this.noteButton().nativeElement.focus();
  }
}
