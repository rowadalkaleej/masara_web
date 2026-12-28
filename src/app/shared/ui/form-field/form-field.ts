import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { of, switchMap } from 'rxjs';
import { controlErrorKey } from '../../forms/control-error-key';

/**
 * Label, control, hint and error message, laid out as in the prototype. The error shown is the first
 * of the control's errors, once it is touched; server errors applied with `applyApiErrors` appear the
 * same way. Project a label-less Material field (defaults: outline, 36 px, no required marker, set in
 * `provideTheme`):
 * `<mat-form-field><input matInput id="nameAr" formControlName="nameAr" /></mat-form-field>`.
 */
@Component({
  selector: 'app-form-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <div class="field">
      <label class="label" [attr.for]="for()" [attr.id]="for() ? for() + '-label' : null">
        {{ label() }}
        @if (required()) {
          <span class="required" aria-hidden="true">*</span>
        }
      </label>
      <ng-content />
      @if (error(); as e) {
        <div class="error" role="alert">{{ e.key | transloco: e.params }}</div>
      } @else if (hint()) {
        <div class="hint" [id]="for() + '-hint'">{{ hint() }}</div>
      }
    </div>
  `,
  styles: `
    .field {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .label {
      font-weight: 600;
      font-size: 13px;
    }
    .required {
      color: var(--color-danger);
      margin-inline-start: 2px;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    .hint {
      font-size: 12px;
      color: var(--color-text-muted);
    }
  `,
})
export class FormField {
  readonly label = input.required<string>();
  /** The id of the projected control, for the label. */
  readonly for = input.required<string>();
  /** Its element has the id `<for>-hint`, for the control's `aria-describedby`. */
  readonly hint = input<string>();
  readonly required = input(false);
  readonly control = input<AbstractControl | null>(null);

  private readonly status = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c?.events ?? of(null))),
  );

  protected readonly error = computed(() => {
    this.status();
    const c = this.control();
    return c && c.invalid && (c.touched || c.errors?.['api']) ? controlErrorKey(c.errors) : null;
  });
}
