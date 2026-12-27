import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, NumberText } from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';
import { SessionObjective } from '../data-access/session-models';
import { numberControl } from '../feature-iep/controls';
import { HIGHEST } from '../feature-iep/objective-values-form';

const MOST = HIGHEST.Quantity;

/**
 * The numbers of a result, typed: a quantity, or the correct answers and the attempts. They are one step to take back. They are recorded
 * by the button, and when the focus goes elsewhere, so that nothing typed is lost.
 */
@Component({
  selector: 'app-typed-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    FormField,
    MatButton,
    MatFormField,
    MatInput,
    NumberText,
    TranslocoPipe,
  ],
  template: `
    <form
      novalidate
      [formGroup]="form"
      (submit)="$event.preventDefault(); done()"
      (focusout)="left($event)"
    >
      @for (key of keys(); track key) {
        <app-form-field
          [label]="'iep.record.numbers.' + key | transloco"
          [for]="key + '-' + objective().objectiveId"
          [control]="form.controls[key]"
        >
          <mat-form-field>
            <input
              matInput
              appNumberText
              [attr.inputmode]="key === 'quantity' ? 'decimal' : 'numeric'"
              [id]="key + '-' + objective().objectiveId"
              [formControlName]="key"
            />
          </mat-form-field>
        </app-form-field>
      }
      <button matButton="outlined" type="submit">
        {{ 'iep.record.numbersDone' | transloco }}
      </button>
    </form>
  `,
  styles: `
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }
    app-form-field {
      flex: 1 1 6rem;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class TypedResult {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly store = inject(SessionRecordStore);

  readonly objective = input.required<SessionObjective>();
  readonly closed = output<void>();

  protected readonly keys = computed(() =>
    this.objective().measurementType === 'Quantity'
      ? (['quantity'] as const)
      : (['correct', 'attempts'] as const),
  );
  protected readonly form = new FormGroup({
    quantity: new FormControl<number | null>(null, [Validators.min(0), Validators.max(MOST)]),
    correct: numberControl(0, MOST, ({ value, parent }) => {
      const attempts = parent?.get('attempts')?.value;
      return value !== null && typeof attempts === 'number' && value > attempts
        ? { api: { code: 'iep.record.numbers.tooManyCorrect' } }
        : null;
    }),
    attempts: numberControl(1, MOST),
  });
  /** Each number as a value of its own: a note that is typed changes none. */
  private readonly quantity = computed(() => this.value()?.quantity ?? null);
  private readonly correct = computed(() => this.value()?.correct ?? null);
  private readonly attempts = computed(() => this.value()?.attempts ?? null);
  private readonly value = computed(
    () => this.store.record().results[this.objective().objectiveId],
  );

  constructor() {
    // A tap, "Undo", "Clear" or an answer of the API gives it another value. Only what somebody is typing stays.
    effect(() => {
      const values = {
        quantity: this.quantity(),
        correct: this.correct(),
        attempts: this.attempts(),
      };
      untracked(() => {
        if (!this.isTyping()) this.form.reset(values);
      });
    });
  }

  /** From one field to the other is no leaving. */
  protected left({ relatedTarget }: FocusEvent): void {
    if (!this.host.nativeElement.contains(relatedTarget as Node | null)) this.take();
  }

  protected done(): void {
    if (this.take()) this.closed.emit();
  }

  /** @returns Whether nothing is left in the form that is not recorded. */
  private take(): boolean {
    const { quantity, correct, attempts } = this.form.controls;
    correct.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) return false;
    if (!this.form.dirty) return true;
    const isQuantity = this.objective().measurementType === 'Quantity';
    const typed = isQuantity ? [quantity] : [correct, attempts];
    const blank = typed.filter((control) => control.value === null);
    // Empty fields change nothing: "Clear" does that.
    if (blank.length === typed.length) return true;
    if (blank.length) {
      for (const control of blank) control.setErrors({ required: true });
      return false;
    }
    this.form.markAsPristine();
    this.store.tap(
      this.objective().objectiveId,
      isQuantity
        ? { quantity: quantity.value }
        : { correct: correct.value, attempts: attempts.value },
    );
    return true;
  }

  private isTyping(): boolean {
    return this.form.dirty && this.host.nativeElement.contains(document.activeElement);
  }
}
