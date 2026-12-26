import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormGroupDirective,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, applyDefinitionErrors } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { SCAN_FILE_ACCEPT, EducationalDiagnosis } from '../data-access/models';
import { scanFileError, diagnosisErrorKey, isOutdated } from '../ui/diagnosis-ui';
import { FilePicker } from '../ui/file-picker';
import { ConsentRecord } from './consent-record';

/**
 * "Consent on file": the date of the guardian's consent and its scan. Optional, and nothing checks it. The saved
 * record shows with its file. A Supervisor saves it, and saving again replaces it. Supervisors also see the ones that were
 * replaced, and who opened each file.
 */
@Component({
  selector: 'app-consent-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ConsentRecord,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    FilePicker,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.consent.title' | transloco }}</h2>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (diagnosis().consent; as c) {
        <app-consent-record
          [diagnosisId]="diagnosis().id"
          [consent]="c"
          [canSeeOpenings]="!!diagnosis().earlierConsents"
        />
        @if (diagnosis().canEdit) {
          <p class="muted">{{ 'diagnosis.consent.replaceHint' | transloco }}</p>
        }
      } @else {
        <p class="muted">{{ 'diagnosis.consent.none' | transloco }}</p>
      }
      @if (diagnosis().canEdit) {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="form-grid">
            <app-form-field
              [label]="'diagnosis.consent.date' | transloco"
              for="consent-date"
              [required]="true"
              [control]="form.controls.consentDate"
            >
              <mat-form-field>
                <input matInput id="consent-date" type="date" formControlName="consentDate" />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'diagnosis.consent.file' | transloco"
              for="consent-file"
              [required]="true"
              [hint]="'diagnosis.scanHint' | transloco"
              [control]="form.controls.file"
            >
              <app-file-picker
                inputId="consent-file"
                [control]="form.controls.file"
                [fileName]="form.controls.file.value?.name"
                [accept]="accept"
              />
            </app-form-field>
          </div>
          <div class="form-actions">
            <button matButton="outlined" type="submit" [disabled]="saving()">
              {{
                (diagnosis().consent ? 'diagnosis.consent.replace' : 'diagnosis.consent.save')
                  | transloco
              }}
            </button>
          </div>
        </form>
      }
      @if (diagnosis().earlierConsents?.length) {
        <div class="earlier">
          <h3>{{ 'diagnosis.consent.earlier' | transloco }}</h3>
          <ul>
            @for (e of diagnosis().earlierConsents; track e.consent.id) {
              <li>
                <app-consent-record
                  [diagnosisId]="diagnosis().id"
                  [consent]="e.consent"
                  [replacedAt]="e.replacedAt"
                  [canSeeOpenings]="true"
                />
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
  styles: `
    .earlier {
      margin-block-start: 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding-block: 12px;
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class ConsentCard implements HasUnsavedChanges {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  private readonly formDirective = viewChild(FormGroupDirective);

  readonly diagnosis = input.required<EducationalDiagnosis>();
  readonly saved = output<EducationalDiagnosis>();
  /** Someone else changed the diagnosis: the page has to load it again. What was filled in here stays. */
  readonly outdated = output<void>();

  protected readonly accept = SCAN_FILE_ACCEPT;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    consentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    file: new FormControl<File | null>(null, [
      Validators.required,
      ({ value }) => {
        const code = value ? scanFileError(value as File) : null;
        return code ? { api: { code } } : null;
      },
    ]),
  });

  hasUnsavedChanges(): boolean {
    const { consentDate, file } = this.form.getRawValue();
    return this.diagnosis().canEdit && !!(consentDate || file);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const { consentDate, file } = this.form.getRawValue();
    if (this.form.invalid || !file || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.saveConsent(this.diagnosis(), file, consentDate).subscribe({
      next: (d) => {
        this.saving.set(false);
        this.formDirective()?.resetForm();
        this.notifications.success('diagnosis.saved');
        this.saved.emit(d);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : diagnosisErrorKey(e),
        );
        if (isOutdated(e)) this.outdated.emit();
      },
    });
  }
}
