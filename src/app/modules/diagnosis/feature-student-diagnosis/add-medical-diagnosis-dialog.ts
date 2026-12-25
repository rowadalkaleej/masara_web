import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionDetails,
  FormField,
  LocalNamePipe,
  applyDefinitionErrors,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  from,
  map,
  merge,
  of,
  reduce,
  switchMap,
} from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import {
  BODY_NAME_MAX,
  BODY_TYPES,
  BodyType,
  MedicalDiagnosisInput,
  MedicalDiagnosisItem,
  MedicalFileKind,
  NOTES_MAX,
  PROFESSIONAL_NAME_MAX,
  RECOMMENDATIONS_MAX,
  REPORT_CODE_MAX,
  REPORT_NUMBER_MAX,
  SEVERITIES,
  Severity,
  Subtype,
} from '../data-access/models';
import {
  diagnosisErrorKey,
  isOutOfReach,
  notAfter,
  optionalText,
  textOrNull,
  todayIn,
} from '../ui/diagnosis-ui';
import { MedicalFileFields, MedicalFileForm, medicalFileForm } from './medical-file-fields';

const MEDICAL_DIAGNOSIS = 'catalog.medical_diagnosis';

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
 * Adds a medical diagnosis to a student, picked from the special education catalog. Only the diagnosis is required.
 * The category comes with it and the sub-types are its own. The files are attached once the record is saved, and one
 * that fails does not undo it.
 */
@Component({
  selector: 'app-add-medical-diagnosis-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    DefinitionPicker,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIcon,
    MedicalFileFields,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.medical.addTitle' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="chosen">
          <app-form-field
            [label]="'diagnosis.medical.fields.diagnosis' | transloco"
            for="medical-diagnosis"
            [required]="true"
            [control]="form.controls.diagnosisId"
          >
            <app-definition-picker
              [type]="type"
              inputId="medical-diagnosis"
              [label]="'diagnosis.medical.fields.diagnosis' | transloco"
              formControlName="diagnosisId"
            />
          </app-form-field>
          <div aria-live="polite">
            @if (category(); as c) {
              <p class="category">
                {{ 'diagnosis.medical.fields.category' | transloco }}:
                <strong>{{ c | localName }}</strong>
              </p>
            } @else if (entryFailed()) {
              <p class="muted category">
                {{ 'diagnosis.medical.entryFailed' | transloco }}
                <button type="button" class="link-button" (click)="again.next()">
                  {{ 'common.retry' | transloco }}
                </button>
              </p>
            }
          </div>
        </div>
        <h3>{{ 'diagnosis.medical.optional' | transloco }}</h3>
        <div class="form-grid">
          <app-form-field
            [label]="'diagnosis.medical.fields.subtype' | transloco"
            for="medical-subtype"
            [control]="form.controls.subtypeCode"
          >
            <mat-form-field>
              <mat-select
                id="medical-subtype"
                aria-labelledby="medical-subtype-label"
                formControlName="subtypeCode"
              >
                <mat-option [value]="null">—</mat-option>
                @for (s of subtypes(); track s.code) {
                  <mat-option [value]="s.code">{{ s | localName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.severity' | transloco"
            for="medical-severity"
            [control]="form.controls.severity"
          >
            <mat-form-field>
              <mat-select
                id="medical-severity"
                aria-labelledby="medical-severity-label"
                formControlName="severity"
              >
                <mat-option [value]="null">—</mat-option>
                @for (s of severities; track s) {
                  <mat-option [value]="s">{{
                    'diagnosis.medical.severities.' + s | transloco
                  }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.reportCode' | transloco"
            for="medical-report-code"
            [control]="form.controls.reportCode"
          >
            <mat-form-field>
              <input matInput id="medical-report-code" dir="auto" formControlName="reportCode" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.diagnosedOn' | transloco"
            for="medical-diagnosed-on"
            [control]="form.controls.diagnosedOn"
          >
            <mat-form-field>
              <input
                matInput
                id="medical-diagnosed-on"
                type="date"
                [attr.max]="today()"
                formControlName="diagnosedOn"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.bodyType' | transloco"
            for="medical-body-type"
            [control]="form.controls.bodyType"
          >
            <mat-form-field>
              <mat-select
                id="medical-body-type"
                aria-labelledby="medical-body-type-label"
                formControlName="bodyType"
              >
                <mat-option [value]="null">—</mat-option>
                @for (b of bodyTypes; track b) {
                  <mat-option [value]="b">{{
                    'diagnosis.medical.bodyTypes.' + b | transloco
                  }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.bodyName' | transloco"
            for="medical-body-name"
            [control]="form.controls.bodyName"
          >
            <mat-form-field>
              <input matInput id="medical-body-name" dir="auto" formControlName="bodyName" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.professionalName' | transloco"
            for="medical-professional-name"
            [control]="form.controls.professionalName"
          >
            <mat-form-field>
              <input
                matInput
                id="medical-professional-name"
                dir="auto"
                formControlName="professionalName"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.reportNumber' | transloco"
            for="medical-report-number"
            [control]="form.controls.reportNumber"
          >
            <mat-form-field>
              <input
                matInput
                id="medical-report-number"
                dir="auto"
                formControlName="reportNumber"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.medical.fields.reportDate' | transloco"
            for="medical-report-date"
            [control]="form.controls.reportDate"
          >
            <mat-form-field>
              <input
                matInput
                id="medical-report-date"
                type="date"
                [attr.max]="today()"
                formControlName="reportDate"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            class="wide"
            [label]="'diagnosis.medical.fields.recommendations' | transloco"
            for="medical-recommendations"
            [control]="form.controls.recommendations"
          >
            <mat-form-field>
              <textarea
                matInput
                id="medical-recommendations"
                rows="3"
                dir="auto"
                formControlName="recommendations"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            class="wide"
            [label]="'diagnosis.medical.fields.notes' | transloco"
            for="medical-notes"
            [control]="form.controls.notes"
          >
            <mat-form-field>
              <textarea
                matInput
                id="medical-notes"
                rows="3"
                dir="auto"
                formControlName="notes"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
        <h3>{{ 'diagnosis.files.optional' | transloco }}</h3>
        @for (file of form.controls.files.controls; track file; let i = $index) {
          <div class="file">
            <app-medical-file-fields [form]="file" [idPrefix]="'medical-file-' + i" />
            <button matButton type="button" [disabled]="busy()" (click)="removeFile(i)">
              <mat-icon svgIcon="delete" /> {{ 'common.remove' | transloco }}
              <span class="cdk-visually-hidden">{{ file.controls.file.value?.name }}</span>
            </button>
          </div>
        }
        <button matButton="outlined" type="button" [disabled]="busy()" (click)="addFile()">
          <mat-icon svgIcon="attach_file" /> {{ 'diagnosis.files.add' | transloco }}
        </button>
        <p class="muted" role="status">
          @if (attaching()) {
            {{ 'diagnosis.files.attaching' | transloco }}
          }
        </p>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .category {
      margin: 8px 0 0;
    }
    h3 {
      margin: 16px 0 12px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
      font-size: 14px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    .wide {
      grid-column: 1 / -1;
    }
    .file {
      margin-block-end: 16px;
    }
  `,
})
export class AddMedicalDiagnosisDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly catalog = inject(DefinitionApis).for(MEDICAL_DIAGNOSIS);
  private readonly ref =
    inject<MatDialogRef<AddMedicalDiagnosisDialog, AddMedicalDiagnosisResult>>(MatDialogRef);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly studentId = inject<string>(MAT_DIALOG_DATA);

  protected readonly type = MEDICAL_DIAGNOSIS;
  protected readonly severities = SEVERITIES;
  protected readonly bodyTypes = BODY_TYPES;
  protected readonly today = computed(() => todayIn(this.settings.timeZone()));
  protected readonly busy = signal(false);
  /** The record is saved and its files are on their way. */
  protected readonly attaching = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    diagnosisId: new FormControl<string | null>(null, Validators.required),
    subtypeCode: new FormControl<string | null>({ value: null, disabled: true }),
    severity: new FormControl<Severity | null>(null),
    reportCode: optionalText(REPORT_CODE_MAX),
    diagnosedOn: new FormControl('', {
      nonNullable: true,
      validators: notAfter(() => this.today()),
    }),
    bodyType: new FormControl<BodyType | null>(null),
    bodyName: optionalText(BODY_NAME_MAX),
    professionalName: optionalText(PROFESSIONAL_NAME_MAX),
    reportNumber: optionalText(REPORT_NUMBER_MAX),
    reportDate: new FormControl('', {
      nonNullable: true,
      validators: notAfter(() => this.today()),
    }),
    recommendations: optionalText(RECOMMENDATIONS_MAX),
    notes: optionalText(NOTES_MAX),
    files: new FormArray<MedicalFileForm>([]),
  });

  /** The chosen diagnosis as the catalog has it: its category and sub-types. The picker's search has neither. */
  private readonly entry = signal<DefinitionDetails | null>(null);
  protected readonly entryFailed = signal(false);
  protected readonly again = new Subject<void>();
  protected readonly category = computed(() => this.entry()?.ancestors.at(-1) ?? null);
  protected readonly subtypes = computed(
    () => (this.entry()?.attributes['subtypes'] as Subtype[] | undefined) ?? [],
  );

  constructor() {
    const { diagnosisId, subtypeCode } = this.form.controls;
    merge(diagnosisId.valueChanges, this.again)
      .pipe(
        switchMap(() => {
          this.entry.set(null);
          this.entryFailed.set(false);
          subtypeCode.reset();
          subtypeCode.disable();
          const id = diagnosisId.value;
          if (!id) return EMPTY;
          return this.catalog.get(id).pipe(
            catchError(() => {
              this.entryFailed.set(true);
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((entry) => {
        this.entry.set(entry);
        if (this.subtypes().length) subtypeCode.enable();
      });
  }

  protected addFile(): void {
    this.form.controls.files.push(medicalFileForm());
  }

  protected removeFile(index: number): void {
    this.form.controls.files.removeAt(index);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    const { diagnosisId, files, ...rest } = this.form.getRawValue();
    if (this.form.invalid || !diagnosisId || this.busy()) return;
    const input: MedicalDiagnosisInput = {
      ...rest,
      diagnosisId,
      reportCode: textOrNull(rest.reportCode),
      diagnosedOn: textOrNull(rest.diagnosedOn),
      bodyName: textOrNull(rest.bodyName),
      professionalName: textOrNull(rest.professionalName),
      reportNumber: textOrNull(rest.reportNumber),
      reportDate: textOrNull(rest.reportDate),
      recommendations: textOrNull(rest.recommendations),
      notes: textOrNull(rest.notes),
    };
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
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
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
