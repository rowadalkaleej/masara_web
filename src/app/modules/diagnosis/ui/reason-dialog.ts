import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogConfig,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors } from '@shared';
import { Observable } from 'rxjs';
import { REASON_MAX } from '../data-access/section-models';
import { diagnosisErrorKey, isOutdated, requiredText, textOrNull } from './diagnosis-ui';

export interface ReasonDialogData<T> {
  /** Translation keys. */
  titleKey: string;
  introKey: string;
  labelKey: string;
  actionKey: string;
  required: boolean;
  /** The action cannot be undone. */
  danger?: boolean;
  /** Does the action. The reason is null when none was given. */
  send: (reason: string | null) => Observable<T>;
}

/** Closes with the API's answer, or with the error when the page behind is out of date. */
export type ReasonDialogResult<T> = { done: T } | { error: ApiError };

/** What `MatDialog.open` needs for the dialog. */
export function reasonDialog<T>(data: ReasonDialogData<T>): MatDialogConfig<ReasonDialogData<T>> {
  return { width: '36rem', maxWidth: 'calc(100vw - 32px)', disableClose: true, data };
}

/** Confirms an action and asks for its reason, which `required` makes necessary. */
@Component({
  selector: 'app-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.titleKey | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="muted">{{ data.introKey | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="data.labelKey | transloco"
          for="reason"
          [required]="data.required"
          [hint]="'diagnosis.referrals.decline.reasonHint' | transloco: { max }"
          [control]="form.controls.reason"
        >
          <mat-form-field>
            <textarea
              matInput
              id="reason"
              rows="4"
              dir="auto"
              formControlName="reason"
              [required]="data.required"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="busy()">
          {{ 'diagnosis.sections.back' | transloco }}
        </button>
        <button matButton="filled" type="submit" [class.danger]="data.danger" [disabled]="busy()">
          {{ data.actionKey | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ReasonDialog<T> {
  private readonly ref = inject<MatDialogRef<ReasonDialog<T>, ReasonDialogResult<T>>>(MatDialogRef);
  protected readonly data = inject<ReasonDialogData<T>>(MAT_DIALOG_DATA);
  protected readonly max = REASON_MAX;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(REASON_MAX), ...(this.data.required ? [requiredText] : [])],
    }),
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.data.send(textOrNull(this.form.getRawValue().reason)).subscribe({
      next: (done) => this.ref.close({ done }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else if (e.code.startsWith('diagnosis.') || isOutdated(e)) {
          // Changed meanwhile, or no longer theirs to change: the page behind is out of date and says so.
          this.ref.close({ error: e });
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
