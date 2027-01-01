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
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, WaitsDirective, staysOpenWhile, TextLangDirective } from '@shared';
import { ID_TYPES, IdType, STUDENT_NUMBER_PREFIX, StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { studentsErrorKey } from './student-ui';

/**
 * Changes a student's ID number (G3, H4): a code goes by SMS to the primary guardian, who reads it to the staff
 * member; the student number follows the new ID. Until a provider is subscribed the SMS is written to the API's
 * console log (H1).
 */
@Component({
  selector: 'app-id-change-dialog',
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
    MatSelect,
    MatOption,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.idChange.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="muted">{{ 'students.idChange.hint' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field [label]="'students.fields.idType' | transloco" for="newIdType">
            <mat-form-field>
              <mat-select id="newIdType" aria-labelledby="newIdType-label" formControlName="idType">
                @for (t of idTypes; track t) {
                  <mat-option [value]="t">{{ 'students.idTypes.' + t | transloco }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'students.idChange.newId' | transloco"
            for="newIdNumber"
            [required]="true"
            [hint]="form.controls.idNumber.value ? prefix + form.controls.idNumber.value : ''"
            [control]="form.controls.idNumber"
          >
            <mat-form-field>
              <input
                matInput
                id="newIdNumber"
                formControlName="idNumber"
                dir="ltr"
                autocomplete="off"
              />
            </mat-form-field>
          </app-form-field>
        </div>
        @if (sentTo(); as phone) {
          <p role="status">{{ 'students.idChange.sent' | transloco: { phone } }}</p>
          <app-form-field
            [label]="'students.idChange.code' | transloco"
            for="idCode"
            [required]="true"
            [control]="form.controls.code"
          >
            <mat-form-field>
              <input
                matInput
                id="idCode"
                formControlName="code"
                dir="ltr"
                inputmode="numeric"
                autocomplete="one-time-code"
              />
            </mat-form-field>
          </app-form-field>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="outlined" type="button" (click)="sendCode()" [appWaits]="busy()">
          {{ (sentTo() ? 'students.idChange.resend' : 'students.idChange.send') | transloco }}
        </button>
        @if (sentTo()) {
          <button matButton="filled" type="submit" [appWaits]="busy()">
            {{ 'students.idChange.change' | transloco }}
          </button>
        }
      </mat-dialog-actions>
    </form>
  `,
})
export class IdChangeDialog {
  private readonly api = inject(StudentsApi);
  private readonly ref = inject(MatDialogRef<IdChangeDialog, StudentDetails>);
  protected readonly student = inject<StudentDetails>(MAT_DIALOG_DATA);
  protected readonly idTypes = ID_TYPES;
  protected readonly prefix = STUDENT_NUMBER_PREFIX;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly form = new FormGroup({
    idType: new FormControl<IdType>(this.student.idType, { nonNullable: true }),
    idNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,20}$/)],
    }),
    code: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  constructor() {
    staysOpenWhile(() => this.busy());
  }

  protected sendCode(): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.requestIdCode(this.student.id).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.sentTo.set(r.phone);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(studentsErrorKey(e));
      },
    });
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.changeId(this.student, v.idType, v.idNumber.trim(), v.code.trim()).subscribe({
      next: (s) => this.ref.close(s),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(studentsErrorKey(e));
      },
    });
  }
}
