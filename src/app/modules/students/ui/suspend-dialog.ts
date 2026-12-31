import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, WaitsDirective } from '@shared';
import { SUSPENSION_REASON_MAX, StudentInBranch } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { formSender } from './form-sender';

/** Suspends the student it is given. Closes with true once they are suspended. */
@Component({
  selector: 'app-suspend-dialog',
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
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.suspension.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p>{{ 'students.suspension.text' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="'students.suspension.reason' | transloco"
          for="suspension-reason"
          [required]="true"
          [hint]="'students.suspension.reasonHint' | transloco"
          [control]="form.controls.reason"
        >
          <mat-form-field>
            <textarea
              matInput
              id="suspension-reason"
              rows="3"
              dir="auto"
              formControlName="reason"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'students.suspension.action' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class SuspendDialog {
  private readonly api = inject(StudentsApi);
  private readonly ref = inject<MatDialogRef<SuspendDialog, boolean>>(MatDialogRef);
  private readonly student = inject<StudentInBranch>(MAT_DIALOG_DATA);
  protected readonly form = new FormGroup({
    reason: new FormControl('', {
      nonNullable: true,
      // Spaces alone are no reason, as the API sees it.
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(SUSPENSION_REASON_MAX),
      ],
    }),
  });
  private readonly sender = formSender(this.form);
  protected readonly busy = this.sender.busy;
  protected readonly error = this.sender.error;

  protected submit(): void {
    this.sender.send(
      () => this.api.suspend(this.student, this.form.getRawValue().reason.trim()),
      () => this.ref.close(true),
    );
  }
}
