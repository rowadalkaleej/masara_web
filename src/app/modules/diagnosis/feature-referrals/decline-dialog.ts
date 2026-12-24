import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DECLINE_REASON_MAX, Referral } from '../data-access/models';
import { diagnosisErrorKey, isOutdated, requiredText } from '../ui/diagnosis-ui';

/** Closes with the declined referral, or with the error when the referral can no longer be declined. */
export type DeclineResult = { referral: Referral } | { error: ApiError };

/** Declines a referral. The reason is required, and the sender reads it. */
@Component({
  selector: 'app-decline-dialog',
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
    <h2 mat-dialog-title>{{ 'diagnosis.referrals.decline.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="muted">{{ 'diagnosis.referrals.decline.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="'diagnosis.referrals.fields.declineReason' | transloco"
          for="decline-reason"
          [required]="true"
          [hint]="'diagnosis.referrals.decline.reasonHint' | transloco: { max }"
          [control]="form.controls.reason"
        >
          <mat-form-field>
            <textarea
              matInput
              id="decline-reason"
              rows="4"
              formControlName="reason"
              required
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'diagnosis.referrals.decline.action' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class DeclineDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject<MatDialogRef<DeclineDialog, DeclineResult>>(MatDialogRef);
  private readonly referralId = inject<string>(MAT_DIALOG_DATA);
  protected readonly max = DECLINE_REASON_MAX;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    reason: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(DECLINE_REASON_MAX)],
    }),
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.declineReferral(this.referralId, this.form.getRawValue().reason.trim()).subscribe({
      next: (referral) => this.ref.close({ referral }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else if (e.code.startsWith('diagnosis.') || isOutdated(e)) {
          // Decided meanwhile, moved to another branch: the page behind is out of date and says so.
          this.ref.close({ error: e });
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
