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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, WaitsDirective } from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import {
  ERASURE_REFUSALS,
  ErasureRefusal,
  ErasureRequestItem,
} from '../data-access/erasure.models';
import { ErasureStudent } from '../ui/erasure-student';
import { TEXT_MAX, studentOf, textOrNull } from '../ui/erasure-ui';
import { formSender } from '../ui/form-sender';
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
    ErasureStudent,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.erasure.refuse.title' | transloco }}</h2>
    <app-erasure-student [student]="student" />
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
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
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
  protected readonly student = studentOf(this.request);
  protected readonly reasons = ERASURE_REFUSALS;
  protected readonly form = new FormGroup({
    reason: new FormControl<ErasureRefusal | null>(null, Validators.required),
    tell: tellControl(),
    note: new FormControl('', { nonNullable: true, validators: Validators.maxLength(TEXT_MAX) }),
  });
  private readonly sender = formSender(this.form);
  protected readonly busy = this.sender.busy;
  protected readonly error = this.sender.error;

  protected submit(): void {
    const { reason, tell, note } = this.form.getRawValue();
    const body = { reason: reason!, tell: tell!, note: textOrNull(note) };
    this.sender.send(
      () => this.api.refuse(this.request.id, body),
      () => this.ref.close(true),
    );
  }
}
