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
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors } from '@shared';
import { CONSENT_FILE_ACCEPT } from '../data-access/models';
import { CENTRE_NAME_MAX, SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { consentFileError, diagnosisErrorKey, isOutdated, requiredText } from '../ui/diagnosis-ui';

/** Closes with the changed section, or with the error when the page behind is out of date. */
export type OutsideReportResult = { section: SectionDetails } | { error: ApiError };

/**
 * Completes a section from the report of an outside licensed centre: the centre's name and the report itself, both
 * required. A report on file stays when no other is chosen.
 */
@Component({
  selector: 'app-outside-report-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    MatIcon,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.outside.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="muted">{{ 'diagnosis.sections.outside.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'diagnosis.sections.outside.centre' | transloco"
            for="outside-centre"
            [required]="true"
            [control]="form.controls.centreName"
          >
            <mat-form-field>
              <input matInput id="outside-centre" dir="auto" formControlName="centreName" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.sections.outside.file' | transloco"
            for="outside-file"
            [required]="!section.outsideReport"
            [hint]="
              ('diagnosis.consent.fileHint' | transloco) +
              (section.outsideReport
                ? ' ' + ('diagnosis.sections.outside.keepsFile' | transloco)
                : '')
            "
            [control]="form.controls.file"
          >
            <div class="picker">
              <button matButton="outlined" type="button" (click)="fileInput.click()">
                <mat-icon svgIcon="upload_file" /> {{ 'diagnosis.files.choose' | transloco }}
              </button>
              <bdi>{{ form.controls.file.value?.name ?? section.outsideReport?.fileName }}</bdi>
              <input
                #fileInput
                id="outside-file"
                class="cdk-visually-hidden"
                type="file"
                tabindex="-1"
                [accept]="accept"
                (change)="choose(fileInput)"
              />
            </div>
          </app-form-field>
        </div>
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
    .picker {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      overflow-wrap: anywhere;
    }
  `,
})
export class OutsideReportDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref =
    inject<MatDialogRef<OutsideReportDialog, OutsideReportResult>>(MatDialogRef);
  protected readonly section = inject<SectionDetails>(MAT_DIALOG_DATA);

  protected readonly accept = CONSENT_FILE_ACCEPT;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    centreName: new FormControl(this.section.outsideReport?.centreName ?? '', {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(CENTRE_NAME_MAX)],
    }),
    file: new FormControl<File | null>(null, [
      ({ value }) => {
        // The same kinds of file and size as a consent file.
        const code = value ? consentFileError(value as File) : null;
        return code ? { api: { code } } : null;
      },
      ...(this.section.outsideReport ? [] : [Validators.required]),
    ]),
  });

  protected choose(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again is noticed.
    input.value = '';
    if (!file) return;
    this.form.controls.file.setValue(file);
    this.form.controls.file.markAsTouched();
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { centreName, file } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.saveOutsideReport(this.section, centreName.trim(), file).subscribe({
      next: (section) => this.ref.close({ section }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (isOutdated(e)) {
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
