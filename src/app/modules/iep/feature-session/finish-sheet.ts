import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective } from '@shared';
import { IepStudent } from '../data-access/models';
import type { SessionQuestion } from '../data-access/session-file-models';
import { SessionRecordStore } from '../data-access/session-record.store';
import { hasResult, isUnanswered } from '../data-access/session-values';
import {
  IEP_STYLES,
  IepIsolatedPipe,
  IepStudentNamePipe,
  IepTextPipe,
  personName,
} from '../ui/iep-ui';
import { IepResultPipe } from '../ui/result-text';
import { countText } from '../ui/setting-text';
import { RecordFields } from './record-fields';
import { LooseNotes, MissingParts } from './record-gaps';
import { QuestionFields } from './session-questions';

/** What the sheet leads to: the end, or the board for a result that is missing, or the files for one of these. */
export type SheetResult = 'done' | 'board' | 'files';

/**
 * The end of a session in one sheet: what was recorded, the questions for during or after the session, when it was held and how long, the
 * notes, what is missing, and the signature. What is typed goes into the record at once and is saved with it, so nothing is lost when the
 * sheet is closed.
 */
@Component({
  selector: 'app-finish-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepIsolatedPipe,
    IepResultPipe,
    IepStudentNamePipe,
    IepTextPipe,
    LooseNotes,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MissingParts,
    QuestionFields,
    RecordFields,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ (isSigned() ? 'iep.record.finish.missingTitle' : 'iep.record.finish.title') | transloco }}
    </h2>
    <mat-dialog-content>
      @if (student) {
        <strong
          ><bdi>{{ student | iepStudentName }}</bdi></strong
        >
      }
      <div [attr.inert]="store.step() ? '' : null">
        <section>
          <h3>{{ worked() }}</h3>
          <ul class="results">
            @for (o of recorded(); track o.objectiveId) {
              <li>
                <span class="name"
                  ><bdi>{{ o.performance | iepText }}</bdi></span
                >
                <strong>{{ store.record().results[o.objectiveId] | iepResult: o }}</strong>
              </li>
            }
          </ul>
          <app-loose-notes />
        </section>
        @for (part of questions(); track part.timing) {
          <section class="questions">
            <h3>{{ 'iep.record.questions.' + part.timing | transloco }}</h3>
            <app-question-fields place="sheet" [questions]="part.questions" />
          </section>
        }
        <app-record-fields />
      </div>
      <app-missing-parts
        [hintKey]="isSigned() ? 'iep.record.finish.completeLater' : 'iep.record.finish.whatLater'"
      />
      @if (!isSigned()) {
        <p class="signature">
          {{ 'iep.record.finish.signature' | transloco: { name: (me() | iepIsolated) } }}
        </p>
      }
      @if (store.stepError(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (asks()) {
        <button matButton="outlined" type="button" [appWaits]="isBusy()" (click)="finishLater()">
          {{ 'iep.record.finish.signLater' | transloco }}
        </button>
        <button matButton="filled" type="button" [appWaits]="isBusy()" (click)="completeNow()">
          {{ 'iep.record.finish.completeNow' | transloco }}
        </button>
      } @else {
        <button matButton type="button" mat-dialog-close [appWaits]="isBusy()">
          {{ 'iep.record.finish.back' | transloco }}
        </button>
        @if (!isSigned()) {
          <button matButton="filled" type="button" [appWaits]="isBusy()" (click)="sign()">
            {{ 'iep.record.finish.sign' | transloco }}
          </button>
        } @else if (!store.missing().length) {
          <button matButton="filled" type="button" [appWaits]="isBusy()" (click)="complete()">
            {{ 'iep.record.finish.complete' | transloco }}
          </button>
        }
      }
    </mat-dialog-actions>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        --mat-button-filled-container-height: 48px;
        --mat-button-outlined-container-height: 48px;
        --mat-button-text-container-height: 48px;
      }
      ul {
        margin: 0;
        padding-inline-start: 24px;
      }
      p {
        margin: 4px 0;
      }
      .results {
        list-style: none;
        padding: 0;
      }
      .results li {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0 12px;
        padding-block: 8px;
        border-block-end: 1px solid var(--color-border);
      }
      .questions {
        margin-block-start: 16px;
      }
      .name {
        flex: 1 1 12rem;
        overflow-wrap: anywhere;
      }
      .signature {
        font-weight: 500;
      }
      .alert {
        margin: 8px 0 0;
      }
      mat-dialog-actions {
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class FinishSheet implements HasUnsavedChanges {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<FinishSheet, SheetResult>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(SessionRecordStore);
  /** Only where the page is about more than one. */
  protected readonly student = inject<IepStudent | null>(MAT_DIALOG_DATA);

  private readonly fields = viewChild(RecordFields);
  private readonly questionFields = viewChildren(QuestionFields);
  private readonly missing = viewChild(MissingParts);
  /** Those for before the session that had no answer when they came into the sheet. They stay while they are answered. */
  private readonly unansweredBefore = linkedSignal<readonly SessionQuestion[], Set<string>>({
    source: () => this.store.session()?.questions ?? [],
    computation: (questions, previous) => {
      const record = untracked(this.store.record);
      const now = questions.filter((q) => q.timing === 'BeforeSession' && isUnanswered(record, q));
      return new Set([...(previous?.value ?? []), ...now.map((q) => q.id)]);
    },
  });
  protected readonly questions = computed(() => {
    const questions = this.store.session()?.questions ?? [];
    return [
      {
        timing: 'BeforeSession',
        questions: questions.filter((q) => this.unansweredBefore().has(q.id)),
      },
      {
        timing: 'DuringOrAfterSession',
        questions: questions.filter((q) => q.timing === 'DuringOrAfterSession'),
      },
    ].filter((part) => part.questions.length > 0);
  });
  /** "Sign" was pressed while something is missing. */
  private readonly isAsked = signal(false);
  protected readonly asks = computed(
    () => this.isAsked() && !this.isSigned() && this.store.missing().length > 0,
  );
  protected readonly isSigned = computed(() => this.store.session()?.status === 'Incomplete');
  protected readonly isBusy = computed(() => !!this.store.step());
  protected readonly recorded = computed(() =>
    this.store.board().filter((o) => hasResult(this.store.record().results[o.objectiveId])),
  );
  protected readonly worked = computed(() =>
    countText('iep.record.worked', this.recorded().length, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    ),
  );
  protected readonly me = computed(() => {
    const user = this.auth.user();
    if (!user) return '';
    return personName({ ...user, fullNameEn: user.fullNameEn ?? null }, this.language.code());
  });

  constructor() {
    // A value that was refused is only in its field.
    effect((onCleanup) => {
      const form = this.fields()?.form;
      const watch = form?.statusChanges.subscribe(() => (this.ref.disableClose = form.invalid));
      onCleanup(() => watch?.unsubscribe());
    });
    // The page says what became of it.
    effect(() => {
      if (!this.store.session()?.canRecord || this.store.conflict()) this.ref.close('done');
    });
  }

  /** A value that was refused is not in the record. */
  hasUnsavedChanges(): boolean {
    return !!this.fields()?.form.invalid;
  }

  protected async sign(): Promise<void> {
    if (!this.isFilledIn()) return;
    if (!this.store.missing().length && (await this.store.sign(false))) {
      this.ref.close('done');
      return;
    }
    // The API can say that something is missing which the page did not expect.
    if (this.store.missing().length) this.ask();
  }

  protected async finishLater(): Promise<void> {
    if (this.isFilledIn() && (await this.store.sign(true))) this.ref.close('done');
  }

  protected async complete(): Promise<void> {
    if (this.isFilledIn() && (await this.store.complete())) this.ref.close('done');
  }

  /** Leads to the first thing that is missing. */
  protected completeNow(): void {
    this.isAsked.set(false);
    const [first] = this.store.missing();
    switch (first) {
      case 'Result':
        return this.ref.close('board');
      case 'File':
        return this.ref.close('files');
      case 'Answer':
        this.questionFields().some((part) => part.focusUnanswered());
        return;
      default:
        this.fields()?.focus(first);
    }
  }

  private ask(): void {
    this.isAsked.set(true);
    afterNextRender(() => this.missing()?.focus(), { injector: this.injector });
  }

  private isFilledIn(): boolean {
    return !!this.fields()?.isFilledIn();
  }
}
