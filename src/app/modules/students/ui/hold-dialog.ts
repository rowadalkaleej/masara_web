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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors } from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { HOLD_REASONS, HoldReason } from '../data-access/erasure.models';
import { TEXT_MAX, textOrNull } from './erasure-ui';
import { StudentNamePipe, studentsErrorKey } from './student-ui';

export interface HoldDialogData {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
}

/** Places a hold on a student. Closes with true once it stands. */
@Component({
  selector: 'app-hold-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    StudentNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.erasure.hold.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p>
          <strong
            ><bdi>{{ data | studentName }}</bdi></strong
          >
        </p>
        <p>{{ 'students.erasure.hold.text' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="fields">
          <app-form-field
            [label]="'students.erasure.hold.reason' | transloco"
            for="hold-reason"
            [required]="true"
            [control]="form.controls.reason"
          >
            <mat-radio-group
              id="hold-reason"
              aria-labelledby="hold-reason-label"
              formControlName="reason"
            >
              @for (r of reasons; track r) {
                <mat-radio-button [value]="r">{{
                  'students.erasure.hold.reasons.' + r | transloco
                }}</mat-radio-button>
              }
            </mat-radio-group>
          </app-form-field>
          <app-form-field
            [label]="'students.erasure.note' | transloco"
            for="hold-note"
            [hint]="'students.erasure.noteHint' | transloco"
            [control]="form.controls.note"
          >
            <mat-form-field>
              <textarea
                matInput
                id="hold-note"
                rows="2"
                dir="auto"
                formControlName="note"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'students.erasure.hold.action' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    .fields {
      display: grid;
      gap: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    mat-radio-group {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class HoldDialog {
  private readonly api = inject(ErasureApi);
  private readonly ref = inject<MatDialogRef<HoldDialog, boolean>>(MatDialogRef);
  protected readonly data = inject<HoldDialogData>(MAT_DIALOG_DATA);
  protected readonly reasons = HOLD_REASONS;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    reason: new FormControl<HoldReason | null>(null, Validators.required),
    note: new FormControl('', { nonNullable: true, validators: Validators.maxLength(TEXT_MAX) }),
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { reason, note } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.placeHold(this.data.studentId, { reason: reason!, note: textOrNull(note) }).subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : studentsErrorKey(e),
        );
      },
    });
  }
}
