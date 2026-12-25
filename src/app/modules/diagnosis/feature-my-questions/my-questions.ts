import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnChanges,
  SimpleChanges,
  afterNextRender,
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
import { clearApiErrors } from '@shared';
import { MyChildDiagnosisApi } from '../data-access/my-child-diagnosis.api';
import { Questions } from '../data-access/parent-item-models';
import { refuseAnswers } from '../feature-section/section-form';
import { diagnosisErrorKey } from '../ui/diagnosis-ui';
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
  imports: [ReactiveFormsModule, TranslocoPipe, MatButton, QuestionRow],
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
      <div class="form-actions">
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class MyQuestions implements OnChanges {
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

  ngOnChanges({ questions }: SimpleChanges<MyQuestions>): void {
    // The rows need their controls, so the form follows before they are drawn.
    if (questions) showQuestions(this.form, this.questions(), { keepTyped: true });
  }

  protected beforeUnload(event: Event): void {
    if (this.form.dirty) event.preventDefault();
  }

  protected save(): void {
    if (this.busy()) return;
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.errors.set(this.form.invalid ? ['validation.failed'] : []);
    if (this.form.invalid) {
      this.showInvalid();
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
          this.showInvalid();
        } else {
          const key = diagnosisErrorKey(e);
          this.errors.set(key ? [key] : []);
        }
      },
    });
  }

  /** Leads to the first field with an error: it can be far from the save button. */
  private showInvalid(): void {
    afterNextRender(
      () => {
        const field = this.host.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid');
        field?.focus();
        field?.scrollIntoView?.({ block: 'center' });
      },
      { injector: this.injector },
    );
  }
}
