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
import { Router } from '@angular/router';
import { ApiError, NotificationService, StudentActionTarget } from '@core';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors, WaitsDirective, TextLangDirective } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { REPORT_MAX } from '../data-access/models';
import { DxNamePipe, diagnosisErrorKey, requiredText } from '../ui/diagnosis-ui';

/**
 * Sends a referral for a student: a short report of what was observed. Opened from the student file, outside this
 * module's routes, so it provides its own translations. After sending, the referral opens.
 */
@Component({
  selector: 'app-refer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    DxNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  providers: [provideTranslocoScope('diagnosis')],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.refer.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p>
          <strong
            ><bdi>{{ student | dxName }}</bdi></strong
          >
          · <bdi dir="ltr">{{ student.studentNumber }}</bdi>
        </p>
        <p class="muted">{{ 'diagnosis.refer.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="'diagnosis.referrals.fields.report' | transloco"
          for="referral-report"
          [required]="true"
          [hint]="'diagnosis.refer.reportHint' | transloco: { max }"
          [control]="form.controls.report"
        >
          <mat-form-field>
            <textarea
              matInput
              id="referral-report"
              rows="8"
              formControlName="report"
              required
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'diagnosis.refer.send' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ReferDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject<MatDialogRef<ReferDialog>>(MatDialogRef);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly student = inject<StudentActionTarget>(MAT_DIALOG_DATA);
  protected readonly max = REPORT_MAX;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    report: new FormControl('', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(REPORT_MAX)],
    }),
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.sendReferral(this.student.id, this.form.getRawValue().report.trim()).subscribe({
      next: (referral) => {
        this.ref.close();
        this.notifications.success('diagnosis.refer.sent');
        void this.router.navigate(['/diagnosis/referrals', referral.id]);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : diagnosisErrorKey(e),
        );
      },
    });
  }
}
