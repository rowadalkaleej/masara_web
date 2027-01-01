import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  Tag,
  translationChanges,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepObjective, NOTE_MAX, ReviewFlag } from '../data-access/models';
import { objectiveOf } from '../ui/free-points';
import { IepIsolatedPipe, IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { countText } from '../ui/setting-text';
import { textControl } from './controls';
import { WrittenField } from './section-form';

/** What somebody does about a flag: a note on what will be tried, another target or mastery rule, or a dismissal. */
export type FlagAction = 'answer' | 'change' | 'dismiss';

/** Why an objective needs review and since when, its answer, and what the caller can do about it. */
@Component({
  selector: 'app-review-flag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepPersonPipe,
    IepTextPipe,
    MatButton,
    Tag,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    @let f = flag();
    <p>
      <app-tag tone="waiting">{{ 'iep.review.title' | transloco }}</app-tag>
      {{ why() }}
      <span class="muted">{{
        'iep.review.since' | transloco: { date: (f.since | appDate | iepIsolated) }
      }}</span>
    </p>
    @if (f.answer; as answer) {
      <p class="text">
        @if (answer.note) {
          {{ 'iep.review.willTry' | transloco }} <bdi>{{ answer.note }}</bdi>&ngsp;
        } @else {
          {{ 'iep.review.changed' | transloco }}
        }
        <span class="muted">
          <bdi>{{ answer.by | iepPerson }}</bdi> · <bdi>{{ answer.at | appDate }}</bdi>
        </span>
      </p>
    }
    @if (canAct()) {
      <div class="buttons">
        @for (a of actions; track a.action) {
          <button matButton="outlined" type="button" (click)="act.emit(a.action)">
            {{ a.key | transloco }}
            <span class="cdk-visually-hidden"
              >{{ 'iep.review.kinds.' + f.kind | transloco }},
              {{ objective().performance | iepText }}</span
            >
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 12px;
    }
    p {
      margin: 0 0 8px;
      overflow-wrap: anywhere;
    }
    .text bdi {
      white-space: pre-line;
    }
    .muted {
      color: var(--color-text-muted);
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class ReviewFlagView {
  private readonly language = inject(LanguageService);
  private readonly store = inject(IepStore);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly flag = input.required<ReviewFlag>();
  readonly objective = input.required<IepObjective>();
  /** The caller may answer it, and no form of the objective is open. */
  readonly canAct = input.required<boolean>();
  readonly act = output<FlagAction>();

  protected readonly actions = [
    { action: 'answer', key: 'iep.review.answer.open' },
    { action: 'change', key: 'iep.review.change' },
    { action: 'dismiss', key: 'iep.review.dismiss.open' },
  ] as const;

  /** With the number of the IEP that is behind it. */
  protected readonly why = computed(() => {
    this.translations();
    const { kind } = this.flag();
    const settings = this.store.iep()!.settings;
    const t = (key: string, params?: Record<string, unknown>): string =>
      this.transloco.translate(key, params);
    const number =
      kind === 'NoImprovement' ? settings.sessionsWithoutImprovement : settings.daysWithoutSession;
    return countText(`iep.review.reasons.${kind}`, number ?? 0, this.language.code(), t);
  });
}

/** The note of an answer or of a dismissal. */
@Component({
  selector: 'app-review-flag-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, ReactiveFormsModule, TranslocoPipe, WrittenField, WaitsDirective],
  template: `
    @let key = 'iep.review.' + action();
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form (submit)="$event.preventDefault(); save()" novalidate>
      <p>
        {{
          'iep.review.about' | transloco: { kinds: ('iep.review.kinds.' + flag().kind | transloco) }
        }}
      </p>
      <p class="muted">{{ key + '.hint' | transloco }}</p>
      <app-written-field
        [label]="key + '.note' | transloco"
        [inputId]="'flag-note-' + flag().id"
        [control]="note"
        [max]="max"
        [required]="true"
      />
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ key + '.send' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
  `,
})
export class ReviewFlagForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  readonly flag = input.required<ReviewFlag>();
  readonly action = input.required<'answer' | 'dismiss'>();
  readonly closed = output<void>();

  protected readonly max = NOTE_MAX;
  protected readonly note = textControl(NOTE_MAX);
  protected readonly error = signal<string | null>(null);

  hasUnsavedChanges(): boolean {
    return this.note.dirty;
  }

  protected save(): void {
    this.note.markAsTouched();
    if (this.note.invalid) return;
    this.error.set(null);
    const [{ id }, { id: flag }, action] = [this.objective(), this.flag(), this.action()];
    this.store.save((iep) => this.api.noteOnFlag(iep, id, flag, action, this.note.value.trim()), {
      done: () => this.closed.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!objectiveOf(iep, id)?.reviewFlags.some((f) => f.id === flag),
    });
  }
}
