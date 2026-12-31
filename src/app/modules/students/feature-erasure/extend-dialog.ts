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
import { FormField, NumberText, WaitsDirective } from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ErasureRequestItem } from '../data-access/erasure.models';
import { ErasureStudent } from '../ui/erasure-student';
import { EXTENSION_DAYS_MAX, EXTENSION_REASON_MAX, notBlank, studentOf } from '../ui/erasure-ui';
import { formSender } from '../ui/form-sender';
import { TellChoice, tellControl } from '../ui/tell-choice';

/** Extends the time to answer a request, once. Closes with true once it is extended. */
@Component({
  selector: 'app-extend-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    NumberText,
    TellChoice,
    ErasureStudent,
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
    <h2 mat-dialog-title>{{ 'students.erasure.extend.title' | transloco }}</h2>
    <app-erasure-student [student]="student" />
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="fields">
          <app-form-field
            [label]="'students.erasure.extend.days' | transloco"
            for="extend-days"
            [required]="true"
            [hint]="'students.erasure.extend.hint' | transloco"
            [control]="form.controls.days"
          >
            <mat-form-field>
              <input
                matInput
                appNumberText
                id="extend-days"
                inputmode="numeric"
                formControlName="days"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'students.erasure.extend.reason' | transloco"
            for="extend-reason"
            [required]="true"
            [hint]="'students.erasure.extend.reasonHint' | transloco"
            [control]="form.controls.reason"
          >
            <mat-form-field>
              <textarea
                matInput
                id="extend-reason"
                rows="3"
                dir="auto"
                formControlName="reason"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-tell-choice
            [control]="form.controls.tell"
            [contact]="request.contact"
            rule="ruleExtension"
          />
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'students.erasure.extend.title' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields {
      display: grid;
      gap: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ExtendDialog {
  private readonly api = inject(ErasureApi);
  private readonly ref = inject<MatDialogRef<ExtendDialog, boolean>>(MatDialogRef);
  protected readonly request = inject<ErasureRequestItem>(MAT_DIALOG_DATA);
  protected readonly student = studentOf(this.request);
  protected readonly form = new FormGroup({
    days: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(EXTENSION_DAYS_MAX),
      ({ value }) => (value === null || Number.isInteger(value) ? null : { integer: true }),
    ]),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(EXTENSION_REASON_MAX)],
    }),
    tell: tellControl(),
  });
  private readonly sender = formSender(this.form);
  protected readonly busy = this.sender.busy;
  protected readonly error = this.sender.error;

  protected submit(): void {
    const { days, reason, tell } = this.form.getRawValue();
    this.sender.send(
      () => this.api.extend(this.request.id, { days: days!, reason: reason.trim(), tell: tell! }),
      () => this.ref.close(true),
    );
  }
}
