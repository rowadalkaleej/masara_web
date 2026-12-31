import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { applyDefinitionErrors, focusAfterRemoval, todayIn, WaitsDirective } from '@shared';
import { Observable, catchError, concatMap, from, map, of, reduce, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MedicalDiagnosisItem, MedicalFileKind } from '../data-access/models';
import { diagnosisErrorKey, isOutOfReach } from '../ui/diagnosis-ui';
import {
  MedicalDiagnosisFields,
  medicalDiagnosisForm,
  medicalDiagnosisInput,
} from './medical-diagnosis-fields';
import { MedicalFileFields, MedicalFileForm, medicalFileForm } from './medical-file-fields';

/** A file that could not be attached, with the message key of the reason when there is one to give. */
export interface FailedFile {
  name: string;
  reason: string | null;
}

/** The saved record, and the files that could not be attached to it. */
export interface AddedMedicalDiagnosis {
  item: MedicalDiagnosisItem;
  failed: FailedFile[];
}

/** Closes with the new record, or with the error when the user can no longer add one for this student. */
export type AddMedicalDiagnosisResult = AddedMedicalDiagnosis | { error: ApiError };

/**
 * Adds a medical diagnosis to a student. The files are attached once the record is saved, and one that fails does not
 * undo it.
 */
@Component({
  selector: 'app-add-medical-diagnosis-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatIcon,
    MedicalDiagnosisFields,
    MedicalFileFields,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.medical.addTitle' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-medical-diagnosis-fields [form]="form.controls.details" />
        <h3>{{ 'diagnosis.files.optional' | transloco }}</h3>
        @for (file of form.controls.files.controls; track file; let i = $index) {
          <div class="file">
            <app-medical-file-fields [form]="file" [idPrefix]="'medical-file-' + i" />
            <button
              matButton
              type="button"
              data-removes
              [appWaits]="busy()"
              (click)="removeFile(i)"
            >
              <mat-icon svgIcon="delete" /> {{ 'common.remove' | transloco }}
              <span class="cdk-visually-hidden">{{ file.controls.file.value?.name }}</span>
            </button>
          </div>
        }
        <button
          matButton="outlined"
          type="button"
          data-after-removal="add"
          [appWaits]="busy()"
          (click)="addFile()"
        >
          <mat-icon svgIcon="attach_file" /> {{ 'diagnosis.files.add' | transloco }}
        </button>
        <p class="muted" role="status">
          @if (attaching()) {
            {{ 'diagnosis.files.attaching' | transloco }}
          }
        </p>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    h3 {
      margin: 16px 0 12px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
      font-size: 14px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    .file {
      margin-block-end: 16px;
    }
  `,
})
export class AddMedicalDiagnosisDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref =
    inject<MatDialogRef<AddMedicalDiagnosisDialog, AddMedicalDiagnosisResult>>(MatDialogRef);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly studentId = inject<string>(MAT_DIALOG_DATA);

  protected readonly busy = signal(false);
  /** The record is saved and its files are on their way. */
  protected readonly attaching = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    details: medicalDiagnosisForm(() => todayIn(this.settings.timeZone())),
    files: new FormArray<MedicalFileForm>([]),
  });

  constructor() {
    focusAfterRemoval(toSignal(this.form.controls.files.valueChanges));
  }

  protected addFile(): void {
    this.form.controls.files.push(medicalFileForm());
  }

  protected removeFile(index: number): void {
    this.form.controls.files.removeAt(index);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    const input = medicalDiagnosisInput(this.form.controls.details);
    if (this.form.invalid || !input || this.busy()) return;
    const { files } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    const saved = this.api.addMedicalDiagnosis(this.studentId, input).pipe(
      switchMap((item) => {
        this.attaching.set(files.length > 0);
        return this.attachAll(item, files);
      }),
    );
    saved.subscribe({
      next: (added) => this.ref.close(added),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutOfReach(e)) {
          this.ref.close({ error: e });
          return;
        }
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form.controls.details, e)[0] ?? null)
            : diagnosisErrorKey(e),
        );
      },
    });
  }

  /** One after the other, because each answer is the record with the files it has by then. Never fails. */
  private attachAll(
    item: MedicalDiagnosisItem,
    files: { file: File | null; kind: MedicalFileKind | null }[],
  ): Observable<AddedMedicalDiagnosis> {
    return from(files).pipe(
      concatMap(({ file, kind }) =>
        this.api.attachMedicalFile(item.id, file!, kind!).pipe(
          map((attached) => ({ item: attached })),
          catchError((e: ApiError) =>
            of({ failed: { name: file!.name, reason: diagnosisErrorKey(e) } }),
          ),
        ),
      ),
      reduce(
        (added: AddedMedicalDiagnosis, one) =>
          'item' in one
            ? { ...added, item: one.item }
            : { ...added, failed: [...added.failed, one.failed] },
        { item, failed: [] },
      ),
    );
  }
}
