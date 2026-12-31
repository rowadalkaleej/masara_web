import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { applyDefinitionErrors, WaitsDirective } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem } from '../data-access/models';
import { diagnosisErrorKey, isOutOfReach } from '../ui/diagnosis-ui';
import { MedicalFileFields, medicalFileForm } from './medical-file-fields';

/** A record with the file that has just been attached to it. */
export interface AttachedFile {
  item: MedicalDiagnosisItem;
  fileName: string;
}

/** Closes with the attached file, or with the error when the user can no longer attach one to this record. */
export type AttachFileResult = AttachedFile | { error: ApiError };

/** Attaches one file to a medical diagnosis. Its kind is required. */
@Component({
  selector: 'app-attach-file-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    MedicalFileFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.files.attach' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-medical-file-fields [form]="form" idPrefix="attach" />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'diagnosis.files.attach' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class AttachFileDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject<MatDialogRef<AttachFileDialog, AttachFileResult>>(MatDialogRef);
  private readonly diagnosisId = inject<string>(MAT_DIALOG_DATA);

  protected readonly form = medicalFileForm();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    this.form.markAllAsTouched();
    const { file, kind } = this.form.getRawValue();
    if (this.form.invalid || !file || !kind || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.attachMedicalFile(this.diagnosisId, file, kind).subscribe({
      next: (item) => this.ref.close({ item, fileName: file.name }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutOfReach(e)) {
          this.ref.close({ error: e });
          return;
        }
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : diagnosisErrorKey(e),
        );
      },
    });
  }
}
