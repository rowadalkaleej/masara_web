import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnChanges,
  SimpleChanges,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  LocalNamePipe,
  clearApiErrors,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { MyChildDiagnosisApi } from '../data-access/my-child-diagnosis.api';
import { Question, Questions } from '../data-access/parent-item-models';
import { diagnosisErrorKey } from '../ui/diagnosis-ui';
import { focusFirstInvalid, refuseAnswers } from '../ui/item-forms';
import { QuestionRow } from './question-row';
import { questionAnswers, questionsForm, showQuestions } from './questions-form';

/** Refusals that mean the questions are no longer what this form shows. */
const OUTDATED = new Set([
  'common.concurrency_conflict',
  'diagnosis.parent_items.off',
  'diagnosis.parent_items.closed',
  'diagnosis.parent_items.item_not_asked',
  'diagnosis.parent_items.item_not_in_diagnosis',
]);

/**
 * The questions of one open diagnosis as one form with one save button. Every answer is optional. All guardians of the
 * child share the answers, so another one may save first: what was typed here is never dropped for that.
 */
@Component({
  selector: 'app-my-questions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    MatButton,
    QuestionRow,
    WaitsDirective,
    TextLangDirective,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      @for (q of current().items; track q.itemId) {
        <app-question-row
          class="question"
          [question]="q"
          [meanings]="current().ratingMeanings"
          [form]="form.controls.answers.controls[q.itemId]"
        />
      }
      @for (e of errors(); track e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (gone().length) {
        <div class="alert alert-warning gone" role="alert">
          <div>
            {{ 'diagnosis.myQuestions.notKept' | transloco }}
            <ul>
              @for (q of gone(); track q.itemId) {
                <li>
                  <bdi>{{ q | localName }}</bdi>
                </li>
              }
            </ul>
          </div>
        </div>
      }
      <div class="form-actions">
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class MyQuestions implements OnChanges, HasUnsavedChanges {
  private readonly api = inject(MyChildDiagnosisApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly notifications = inject(NotificationService);

  readonly studentId = input.required<string>();
  readonly questions = input.required<Questions>();
  /** Why the questions were loaded again, as a translation key. */
  readonly reason = input<string | null>(null);
  /** The questions have to be loaded again. The value is the reason, as a translation key. */
  readonly outdated = output<string | null>();

  protected readonly form = questionsForm();
  protected readonly busy = signal(false);
  protected readonly errors = linkedSignal<string[]>(() => {
    const reason = this.reason();
    return reason ? [reason] : [];
  });
  protected readonly current = linkedSignal(() => this.questions());
  /** The questions that went away with an answer that was typed and not saved. */
  protected readonly gone = signal<Question[]>([]);

  ngOnChanges({ questions }: SimpleChanges<MyQuestions>): void {
    if (!questions) return;
    const { controls } = this.form.controls.answers;
    const ids = new Set(this.questions().items.map((i) => i.itemId));
    this.gone.set(
      (questions.previousValue?.items ?? []).filter(
        ({ itemId }) => !ids.has(itemId) && controls[itemId]?.dirty,
      ),
    );
    // The rows need their controls, so the form follows before they are drawn.
    showQuestions(this.form, this.questions(), { keepTyped: true });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected save(): void {
    if (this.busy()) return;
    this.gone.set([]);
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.errors.set(this.form.invalid ? ['validation.failed'] : []);
    if (this.form.invalid) {
      focusFirstInvalid(this.host, this.injector);
      return;
    }
    const questions = this.current();
    const answers = questionAnswers(this.form, questions);
    const sent = JSON.stringify(answers);
    this.busy.set(true);
    this.api.answer(this.studentId(), questions, answers).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success('diagnosis.myQuestions.saved');
        // Something typed while the request ran is not saved yet.
        const keepTyped = JSON.stringify(questionAnswers(this.form, questions)) !== sent;
        showQuestions(this.form, saved, { keepTyped });
        this.current.set(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.status === 404) {
          this.outdated.emit('diagnosis.myDiagnosis.notFound');
        } else if (OUTDATED.has(e.code)) {
          this.outdated.emit(
            e.code === 'common.concurrency_conflict'
              ? 'diagnosis.myQuestions.conflict'
              : diagnosisErrorKey(e),
          );
        } else if (e.code === 'validation.failed') {
          this.errors.set([...new Set([e.code, ...refuseAnswers(this.form, e, answers)])]);
          focusFirstInvalid(this.host, this.injector);
        } else {
          const key = diagnosisErrorKey(e);
          this.errors.set(key ? [key] : []);
        }
      },
    });
  }
}
