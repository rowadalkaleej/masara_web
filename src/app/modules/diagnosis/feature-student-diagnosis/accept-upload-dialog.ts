import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FormField,
  LocalNamePipe,
  applyDefinitionErrors,
  todayIn,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { ReportUploadsApi } from '../data-access/report-uploads.api';
import {
  MEDICAL_FILE_KINDS,
  MedicalDiagnosisItem,
  MedicalFileKind,
  UploadAcceptance,
  WaitingUpload,
} from '../data-access/models';
import { DxNamePipe, diagnosisErrorKey, isOutOfReach, isOutdated } from '../ui/diagnosis-ui';
import {
  MedicalDiagnosisFields,
  medicalDiagnosisForm,
  medicalDiagnosisInput,
} from './medical-diagnosis-fields';

export interface AcceptUploadData {
  upload: WaitingUpload;
  /** The student's medical diagnoses, in either state. */
  records: readonly MedicalDiagnosisItem[];
}

/** Closes with the record that has the file now, or with the error when the page is out of date. */
export type AcceptUploadResult = { item: MedicalDiagnosisItem } | { error: ApiError };

/** Stands for a new medical diagnosis among the ids of the student's. */
const NEW = 'new';

/**
 * Accepts a guardian's upload: what kind of file it is, and which medical diagnosis it belongs to, one the student has
 * or a new one. The API does both in one step.
 */
@Component({
  selector: 'app-accept-upload-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    LocalNamePipe,
    FormField,
    MedicalDiagnosisFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatSelect,
    MatOption,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.uploads.accept.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="upload">
          <strong
            ><bdi>{{ upload.fileName }}</bdi></strong
          >
          · {{ 'diagnosis.uploads.sentBy' | transloco }} <bdi>{{ upload.uploadedBy | dxName }}</bdi>
        </p>
        <p class="muted">{{ 'diagnosis.uploads.accept.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          class="kind"
          [label]="'diagnosis.files.kind' | transloco"
          for="accept-kind"
          [required]="true"
          [control]="form.controls.kind"
        >
          <mat-form-field>
            <mat-select id="accept-kind" aria-labelledby="accept-kind-label" formControlName="kind">
              @for (k of kinds; track k) {
                <mat-option [value]="k">{{ 'diagnosis.files.kinds.' + k | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        @if (records.length) {
          <app-form-field
            [label]="'diagnosis.uploads.accept.record' | transloco"
            for="accept-record"
            [required]="true"
            [control]="form.controls.medicalDiagnosisId"
          >
            <mat-radio-group
              id="accept-record"
              aria-labelledby="accept-record-label"
              formControlName="medicalDiagnosisId"
            >
              @for (r of records; track r.id) {
                <mat-radio-button [value]="r.id">
                  <bdi>{{ r.diagnosis | localName }}</bdi>&ngsp;<span class="muted">
                    · {{ 'diagnosis.medical.states.' + r.state | transloco }}
                    @if (r.report === 'Missing') {
                      · {{ 'diagnosis.report.states.Missing' | transloco }}
                    }
                    · <bdi>{{ r.enteredAt | appDate }}</bdi>
                  </span>
                </mat-radio-button>
              }
              <mat-radio-button [value]="newRecord">{{
                'diagnosis.uploads.accept.new' | transloco
              }}</mat-radio-button>
            </mat-radio-group>
          </app-form-field>
        } @else {
          <p>{{ 'diagnosis.uploads.accept.onlyNew' | transloco }}</p>
        }
        @if (newOpened()) {
          <!-- Hidden and not removed: what was filled in stays when the other choice was only looked at. -->
          <div class="new" [hidden]="form.controls.medicalDiagnosisId.value !== newRecord">
            <app-medical-diagnosis-fields [form]="form.controls.newMedicalDiagnosis" />
          </div>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'diagnosis.uploads.accept.action' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    .upload {
      overflow-wrap: anywhere;
    }
    .kind {
      display: block;
      max-inline-size: 20rem;
      margin-block-end: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    mat-radio-group {
      display: grid;
      gap: 4px;
      overflow-wrap: anywhere;
    }
    .new {
      margin-block-start: 16px;
    }
  `,
})
export class AcceptUploadDialog {
  private readonly api = inject(ReportUploadsApi);
  private readonly ref = inject<MatDialogRef<AcceptUploadDialog, AcceptUploadResult>>(MatDialogRef);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly data = inject<AcceptUploadData>(MAT_DIALOG_DATA);

  protected readonly upload = this.data.upload;
  protected readonly records = this.data.records;
  protected readonly kinds = MEDICAL_FILE_KINDS;
  protected readonly newRecord = NEW;
  protected readonly busy = signal(false);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  /** A new record has been chosen at least once. */
  protected readonly newOpened = signal(!this.records.length);

  /** Named as the body of the request, so that the API's field errors find their fields. */
  protected readonly form = new FormGroup({
    kind: new FormControl<MedicalFileKind>('Report', { nonNullable: true }),
    medicalDiagnosisId: new FormControl<string | null>(
      this.records.length ? null : NEW,
      Validators.required,
    ),
    newMedicalDiagnosis: medicalDiagnosisForm(() => todayIn(this.settings.timeZone())),
  });

  constructor() {
    this.form.controls.medicalDiagnosisId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        if (id === NEW) this.newOpened.set(true);
      });
  }

  protected submit(): void {
    const acceptance = this.acceptance();
    if (!acceptance || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.accept(this.upload, acceptance).subscribe({
      next: (item) => this.ref.close({ item }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e) || isOutOfReach(e)) {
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

  /** What was chosen, or null while something is missing. Only the fields of the choice count. */
  private acceptance(): UploadAcceptance | null {
    const { kind, medicalDiagnosisId, newMedicalDiagnosis } = this.form.controls;
    medicalDiagnosisId.markAsTouched();
    const id = medicalDiagnosisId.value;
    if (!id) return null;
    if (id !== NEW) {
      return { kind: kind.value, medicalDiagnosisId: id, newMedicalDiagnosis: null };
    }
    newMedicalDiagnosis.markAllAsTouched();
    const input = medicalDiagnosisInput(newMedicalDiagnosis);
    return input && { kind: kind.value, medicalDiagnosisId: null, newMedicalDiagnosis: input };
  }
}
