import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FilePicker, FormField, TextLangDirective } from '@shared';
import { MEDICAL_FILE_ACCEPT, MEDICAL_FILE_KINDS, MedicalFileKind } from '../data-access/models';
import { medicalFileError } from '../ui/diagnosis-ui';

export type MedicalFileForm = FormGroup<{
  file: FormControl<File | null>;
  kind: FormControl<MedicalFileKind | null>;
}>;

/** A file to attach with its kind, both required. */
export function medicalFileForm(): MedicalFileForm {
  const kind = new FormControl<MedicalFileKind | null>(null, Validators.required);
  const file = new FormControl<File | null>(null, [
    Validators.required,
    ({ value }) => {
      const code = value ? medicalFileError(value as File, kind.value) : null;
      return code ? { api: { code } } : null;
    },
  ]);
  // Whether an Excel file is accepted depends on the kind.
  kind.valueChanges.subscribe(() => file.updateValueAndValidity());
  return new FormGroup({ file, kind });
}

/** Chooses a file and says what kind it is. */
@Component({
  selector: 'app-medical-file-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatFormField,
    MatSelect,
    MatOption,
    FilePicker,
    TextLangDirective,
  ],
  template: `
    <div class="form-grid" [formGroup]="form()">
      <app-form-field
        [label]="'diagnosis.files.file' | transloco"
        [for]="idPrefix() + '-file'"
        [required]="true"
        [hint]="'diagnosis.files.hint' | transloco"
        [control]="form().controls.file"
      >
        <app-file-picker
          [inputId]="idPrefix() + '-file'"
          [control]="form().controls.file"
          [fileName]="form().controls.file.value?.name"
          [accept]="accept"
        />
      </app-form-field>
      <app-form-field
        [label]="'diagnosis.files.kind' | transloco"
        [for]="idPrefix() + '-kind'"
        [required]="true"
        [control]="form().controls.kind"
      >
        <mat-form-field>
          <mat-select
            [id]="idPrefix() + '-kind'"
            [aria-labelledby]="idPrefix() + '-kind-label'"
            formControlName="kind"
          >
            @for (k of kinds; track k) {
              <mat-option [value]="k">{{ 'diagnosis.files.kinds.' + k | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
    </div>
  `,
})
export class MedicalFileFields {
  readonly form = input.required<MedicalFileForm>();
  /** Keeps the ids apart when several files are on one form. */
  readonly idPrefix = input.required<string>();
  protected readonly kinds = MEDICAL_FILE_KINDS;
  protected readonly accept = MEDICAL_FILE_ACCEPT;
}
