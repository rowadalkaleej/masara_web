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
import {
  ERASURE_REFUSALS,
  ErasureRefusal,
  ErasureRequestItem,
} from '../data-access/erasure.models';
import { TEXT_MAX, textOrNull } from '../ui/erasure-ui';
import { studentsErrorKey } from '../ui/student-ui';
import { TellChoice, tellControl } from '../ui/tell-choice';

/** Refuses a request, for one of the reasons of the list. Closes with true once it is refused. */
@Component({
  selector: 'app-refuse-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    TellChoice,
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
    <h2 mat-dialog-title>{{ 'students.erasure.refuse.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="fields">
          <app-form-field
            [label]="'students.erasure.refuse.reason' | transloco"
            for="refuse-reason"
            [required]="true"
            [control]="form.controls.reason"
          >
            <mat-radio-group
              id="refuse-reason"
              aria-labelledby="refuse-reason-label"
              formControlName="reason"
            >
              @for (r of reasons; track r) {
                <mat-radio-button [value]="r">{{
                  'students.erasure.refusals.' + r | transloco
                }}</mat-radio-button>
              }
            </mat-radio-group>
          </app-form-field>
          <app-tell-choice [control]="form.controls.tell" [contact]="request.contact" />
          <app-form-field
            [label]="'students.erasure.note' | transloco"
            for="refuse-note"
            [hint]="'students.erasure.noteHint' | transloco"
            [control]="form.controls.note"
          >
            <mat-form-field>
              <textarea
                matInput
                id="refuse-note"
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
          {{ 'students.erasure.refuse.title' | transloco }}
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
    mat-radio-group {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class RefuseDialog {
  private readonly api = inject(ErasureApi);
  private readonly ref = inject<MatDialogRef<RefuseDialog, boolean>>(MatDialogRef);
  protected readonly request = inject<ErasureRequestItem>(MAT_DIALOG_DATA);
  protected readonly reasons = ERASURE_REFUSALS;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    reason: new FormControl<ErasureRefusal | null>(null, Validators.required),
    tell: tellControl(),
    note: new FormControl('', { nonNullable: true, validators: Validators.maxLength(TEXT_MAX) }),
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { reason, tell, note } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api
      .refuse(this.request.id, { reason: reason!, tell: tell!, note: textOrNull(note) })
      .subscribe({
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
