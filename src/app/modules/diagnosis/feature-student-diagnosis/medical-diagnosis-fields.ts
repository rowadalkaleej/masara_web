import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DefinitionApis, DefinitionDetails, FormField, LocalNamePipe } from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { EMPTY, Subject, catchError, merge, of, switchMap } from 'rxjs';
import {
  BODY_NAME_MAX,
  BODY_TYPES,
  BodyType,
  MedicalDiagnosisInput,
  NOTES_MAX,
  PROFESSIONAL_NAME_MAX,
  RECOMMENDATIONS_MAX,
  REPORT_CODE_MAX,
  REPORT_NUMBER_MAX,
  SEVERITIES,
  Severity,
  Subtype,
} from '../data-access/models';
import { notAfter, optionalText, textOrNull, todayIn } from '../ui/diagnosis-ui';

const MEDICAL_DIAGNOSIS = 'catalog.medical_diagnosis';

export type MedicalDiagnosisForm = ReturnType<typeof medicalDiagnosisForm>;

/** What a new medical diagnosis can say. Only the diagnosis is required. No date is later than `today`. */
export function medicalDiagnosisForm(today: () => string) {
  return new FormGroup({
    diagnosisId: new FormControl<string | null>(null, Validators.required),
    subtypeCode: new FormControl<string | null>({ value: null, disabled: true }),
    severity: new FormControl<Severity | null>(null),
    reportCode: optionalText(REPORT_CODE_MAX),
    diagnosedOn: new FormControl('', { nonNullable: true, validators: notAfter(today) }),
    bodyType: new FormControl<BodyType | null>(null),
    bodyName: optionalText(BODY_NAME_MAX),
    professionalName: optionalText(PROFESSIONAL_NAME_MAX),
    reportNumber: optionalText(REPORT_NUMBER_MAX),
    reportDate: new FormControl('', { nonNullable: true, validators: notAfter(today) }),
    recommendations: optionalText(RECOMMENDATIONS_MAX),
    notes: optionalText(NOTES_MAX),
  });
}

/** What the API gets for a filled form, or null while the form cannot be sent. */
export function medicalDiagnosisInput(form: MedicalDiagnosisForm): MedicalDiagnosisInput | null {
  const { diagnosisId, ...rest } = form.getRawValue();
  if (form.invalid || !diagnosisId) return null;
  return {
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
}

/**
 * The fields of a new medical diagnosis, picked from the special education catalog. The category comes with the
 * diagnosis and the sub-types are its own.
 */
@Component({
  selector: 'app-medical-diagnosis-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    DefinitionPicker,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <div [formGroup]="form()">
      <div class="chosen">
        <app-form-field
          [label]="'diagnosis.medical.fields.diagnosis' | transloco"
          for="medical-diagnosis"
          [required]="true"
          [control]="form().controls.diagnosisId"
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
          [control]="form().controls.subtypeCode"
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
          [control]="form().controls.severity"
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
          [control]="form().controls.reportCode"
        >
          <mat-form-field>
            <input matInput id="medical-report-code" dir="auto" formControlName="reportCode" />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'diagnosis.medical.fields.diagnosedOn' | transloco"
          for="medical-diagnosed-on"
          [control]="form().controls.diagnosedOn"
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
          [control]="form().controls.bodyType"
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
          [control]="form().controls.bodyName"
        >
          <mat-form-field>
            <input matInput id="medical-body-name" dir="auto" formControlName="bodyName" />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'diagnosis.medical.fields.professionalName' | transloco"
          for="medical-professional-name"
          [control]="form().controls.professionalName"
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
          [control]="form().controls.reportNumber"
        >
          <mat-form-field>
            <input matInput id="medical-report-number" dir="auto" formControlName="reportNumber" />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'diagnosis.medical.fields.reportDate' | transloco"
          for="medical-report-date"
          [control]="form().controls.reportDate"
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
          [control]="form().controls.recommendations"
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
          [control]="form().controls.notes"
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
    </div>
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
  `,
})
export class MedicalDiagnosisFields {
  private readonly catalog = inject(DefinitionApis).for(MEDICAL_DIAGNOSIS);
  private readonly settings = inject(EffectiveSettingsService);

  readonly form = input.required<MedicalDiagnosisForm>();

  protected readonly type = MEDICAL_DIAGNOSIS;
  protected readonly severities = SEVERITIES;
  protected readonly bodyTypes = BODY_TYPES;
  protected readonly today = computed(() => todayIn(this.settings.timeZone()));

  /** The chosen diagnosis as the catalog has it: its category and sub-types. The picker's search has neither. */
  private readonly entry = signal<DefinitionDetails | null>(null);
  protected readonly entryFailed = signal(false);
  protected readonly again = new Subject<void>();
  protected readonly category = computed(() => this.entry()?.ancestors.at(-1) ?? null);
  protected readonly subtypes = computed(
    () => (this.entry()?.attributes['subtypes'] as Subtype[] | undefined) ?? [],
  );

  constructor() {
    toObservable(this.form)
      .pipe(
        switchMap((form) => merge(form.controls.diagnosisId.valueChanges, this.again)),
        switchMap(() => {
          const { diagnosisId, subtypeCode } = this.form().controls;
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
        if (this.subtypes().length) this.form().controls.subtypeCode.enable();
      });
  }
}
