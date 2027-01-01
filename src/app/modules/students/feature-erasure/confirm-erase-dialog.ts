import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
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
import { FormField, westernNumber, TextLangDirective } from '@shared';
import { EndedPeriodItem } from '../data-access/erasure.models';
import { ERASURE_STUDENT_ID } from '../ui/erasure-student';
import { isolate, oneOf, partsKey } from '../ui/erasure-ui';
import { StudentNamePipe } from '../ui/student-ui';

/**
 * Names everybody whose data is about to be erased, with what goes, and asks once. The name of the student is typed in, or
 * with several how many they are, because it cannot be undone. Closes with true to erase.
 */
@Component({
  selector: 'app-confirm-erase-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    StudentNamePipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.erasure.confirm.title' | transloco }}</h2>
    <form (submit)="$event.preventDefault(); submit()" novalidate>
      <mat-dialog-content>
        <ul [id]="studentsId">
          @for (s of students; track s.studentId) {
            <li>
              <strong
                ><bdi>{{ s | studentName }}</bdi></strong
              >&ngsp;<bdi dir="ltr" class="mono">{{ s.studentNumber }}</bdi> <br />{{
                'students.erasure.confirm.goes.' + partsKey(s.parts) | transloco
              }}
            </li>
          }
        </ul>
        <p class="alert alert-danger">{{ 'students.erasure.approve.final' | transloco }}</p>
        <app-form-field
          [label]="
            one
              ? ('students.erasure.typeName'
                | transloco: { name: isolate(students[0] | studentName) })
              : ('students.erasure.confirm.count' | transloco: { count: students.length })
          "
          [hint]="
            one && students[0].nameEn ? ('students.erasure.typeNameHint' | transloco) : undefined
          "
          for="erase-confirm"
          [required]="true"
          [control]="typed"
        >
          <mat-form-field>
            <input
              matInput
              id="erase-confirm"
              dir="auto"
              autocomplete="off"
              [formControl]="typed"
            />
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" class="danger" type="submit">
          {{ 'students.erasure.approve.submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    ul {
      margin: 0 0 16px;
      padding-inline-start: 20px;
    }
    li {
      padding-block: 4px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ConfirmEraseDialog {
  private readonly ref = inject<MatDialogRef<ConfirmEraseDialog, boolean>>(MatDialogRef);
  protected readonly students = inject<readonly EndedPeriodItem[]>(MAT_DIALOG_DATA);
  protected readonly one = this.students.length === 1;
  protected readonly studentsId = ERASURE_STUDENT_ID;
  protected readonly partsKey = partsKey;
  protected readonly isolate = isolate;
  protected readonly typed = new FormControl('', {
    nonNullable: true,
    validators: this.one
      ? oneOf(this.students[0].nameAr, this.students[0].nameEn)
      : ({ value }) =>
          westernNumber(value) === String(this.students.length) ? null : { other: true },
  });

  protected submit(): void {
    this.typed.markAsTouched();
    if (this.typed.valid) this.ref.close(true);
  }
}
