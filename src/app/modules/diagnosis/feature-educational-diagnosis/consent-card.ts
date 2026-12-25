import { DOCUMENT } from '@angular/common';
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
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, applyDefinitionErrors } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { CONSENT_FILE_ACCEPT, EducationalDiagnosis } from '../data-access/models';
import {
  DX_STYLES,
  DxNamePipe,
  consentFileError,
  diagnosisErrorKey,
  isOutdated,
} from '../ui/diagnosis-ui';

/**
 * "Consent on file": the date of the guardian's consent and its scan. Optional, and nothing checks it. The saved
 * record shows with its file. A Supervisor saves it, and saving again replaces it.
 */
@Component({
  selector: 'app-consent-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    MatIcon,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.consent.title' | transloco }}</h2>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (diagnosis().consent; as c) {
        <dl class="fields">
          <dt>{{ 'diagnosis.consent.date' | transloco }}</dt>
          <dd>{{ c.consentDate | appDate }}</dd>
          <dt>{{ 'diagnosis.consent.file' | transloco }}</dt>
          <dd>
            <button
              type="button"
              class="link-button"
              [disabled]="downloading()"
              (click)="download()"
            >
              <span class="cdk-visually-hidden">{{
                'diagnosis.consent.download' | transloco
              }}</span>
              <bdi>{{ c.fileName }}</bdi>
            </button>
          </dd>
          <dt>{{ 'diagnosis.consent.recordedBy' | transloco }}</dt>
          <dd>
            {{ c.recordedBy | dxName }} · <bdi>{{ c.recordedAt | appDate: 'datetime' }}</bdi>
          </dd>
        </dl>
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
              [hint]="'diagnosis.consent.fileHint' | transloco"
              [control]="form.controls.file"
            >
              <div class="picker">
                <button matButton="outlined" type="button" (click)="fileInput.click()">
                  <mat-icon svgIcon="upload_file" /> {{ 'diagnosis.consent.choose' | transloco }}
                </button>
                <bdi>{{ form.controls.file.value?.name }}</bdi>
                <input
                  #fileInput
                  id="consent-file"
                  class="cdk-visually-hidden"
                  type="file"
                  tabindex="-1"
                  [accept]="accept"
                  (change)="pick(fileInput)"
                />
              </div>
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
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .picker {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ConsentCard {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  private readonly document = inject(DOCUMENT);
  private readonly formDirective = viewChild(FormGroupDirective);

  readonly diagnosis = input.required<EducationalDiagnosis>();
  readonly saved = output<EducationalDiagnosis>();
  /** Someone else changed the diagnosis: the page has to load it again. What was filled in here stays. */
  readonly outdated = output<void>();

  protected readonly accept = CONSENT_FILE_ACCEPT;
  protected readonly saving = signal(false);
  protected readonly downloading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    consentDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    file: new FormControl<File | null>(null, [
      Validators.required,
      ({ value }) => {
        const code = value ? consentFileError(value as File) : null;
        return code ? { api: { code } } : null;
      },
    ]),
  });

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again is noticed.
    input.value = '';
    if (!file) return;
    this.form.controls.file.setValue(file);
    this.form.controls.file.markAsTouched();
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

  protected download(): void {
    const consent = this.diagnosis().consent;
    if (!consent) return;
    this.downloading.set(true);
    this.error.set(null);
    this.api.consentFile(this.diagnosis().id).subscribe({
      next: (blob) => {
        this.downloading.set(false);
        const url = URL.createObjectURL(blob);
        const link = this.document.createElement('a');
        link.href = url;
        link.download = consent.fileName;
        link.click();
        // The browser reads the URL after this turn.
        setTimeout(() => URL.revokeObjectURL(url));
      },
      error: (e: ApiError) => {
        this.downloading.set(false);
        // The error body of a file request is not read as JSON, so its code is lost: go by the status.
        this.error.set(
          e.status === 404 ? 'diagnosis.errors.consent.not_found' : diagnosisErrorKey(e),
        );
      },
    });
  }
}
