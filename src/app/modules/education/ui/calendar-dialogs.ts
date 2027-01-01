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
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DateField,
  FormField,
  LocalNamePipe,
  applyDefinitionErrors,
  inlineApiErrorKey,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
  Sentence,
} from '@shared';
import { Observable } from 'rxjs';
import {
  AcademicYearDetails,
  AcademicYearInput,
  TermInput,
  TermItem,
  TermKind,
  TermStatus,
} from '../data-access/models';

export interface YearDialogData {
  year?: AcademicYearDetails;
  save: (input: AcademicYearInput) => Observable<AcademicYearDetails>;
}

/** Create or edit an academic year: names, descriptions and dates (FR-EDU-001). */
@Component({
  selector: 'app-year-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DateField,
    FormField,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.year ? 'education.years.edit' : 'education.years.new') | transloco }}
      @if (data.year; as year) {
        · <bdi>{{ year | localName }}</bdi>
      }
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'definitions.fields.nameAr' | transloco"
            for="yearNameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field>
              <input matInput id="yearNameAr" formControlName="nameAr" dir="rtl" lang="ar" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.nameEn' | transloco"
            for="yearNameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field>
              <input matInput id="yearNameEn" formControlName="nameEn" dir="ltr" lang="en" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.startDate' | transloco"
            for="yearStart"
            [required]="true"
            [control]="form.controls.startDate"
          >
            <app-date-field inputId="yearStart" formControlName="startDate" />
          </app-form-field>
          <app-form-field
            [label]="'education.fields.endDate' | transloco"
            for="yearEnd"
            [required]="true"
            [control]="form.controls.endDate"
          >
            <app-date-field inputId="yearEnd" formControlName="endDate" />
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.descriptionAr' | transloco"
            for="yearDescAr"
            [control]="form.controls.descriptionAr"
          >
            <mat-form-field>
              <textarea
                matInput
                id="yearDescAr"
                formControlName="descriptionAr"
                rows="2"
                dir="rtl"
                lang="ar"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.descriptionEn' | transloco"
            for="yearDescEn"
            [control]="form.controls.descriptionEn"
          >
            <mat-form-field>
              <textarea
                matInput
                id="yearDescEn"
                formControlName="descriptionEn"
                rows="2"
                dir="ltr"
                lang="en"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class YearDialog {
  protected readonly data = inject<YearDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<YearDialog, AcademicYearDetails>);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    nameAr: new FormControl(this.data.year?.nameAr ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    nameEn: new FormControl(this.data.year?.nameEn ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    startDate: new FormControl(this.data.year?.startDate ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    endDate: new FormControl(this.data.year?.endDate ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    descriptionAr: new FormControl(this.data.year?.descriptionAr ?? '', { nonNullable: true }),
    descriptionEn: new FormControl(this.data.year?.descriptionEn ?? '', { nonNullable: true }),
  });

  constructor() {
    staysOpenWhile(() => this.saving());
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.data
      .save({
        nameAr: v.nameAr.trim(),
        nameEn: v.nameEn.trim(),
        startDate: v.startDate,
        endDate: v.endDate,
        descriptionAr: v.descriptionAr.trim() || null,
        descriptionEn: v.descriptionEn.trim() || null,
      })
      .subscribe({
        next: (year) => this.ref.close(year),
        error: (e: ApiError) => {
          this.saving.set(false);
          const rest = e.code === 'validation.failed' ? applyDefinitionErrors(this.form, e) : [];
          this.error.set(rest[0] ?? (e.code === 'validation.failed' ? null : inlineApiErrorKey(e)));
        },
      });
  }
}

export interface TermDialogData {
  term?: TermItem;
  yearStart: string;
  yearEnd: string;
  nextSequence: number;
  save: (input: TermInput) => Observable<TermItem>;
}

/** Add or edit a term (FR-EDU-010…012): kind, names, dates within the year, number and status. */
@Component({
  selector: 'app-term-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DateField,
    FormField,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.term ? 'education.terms.edit' : 'education.terms.new') | transloco }}
      @if (data.term; as term) {
        · <bdi>{{ term | localName }}</bdi>
      }
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">
            <app-sentence [key]="e" [params]="errorArgs()" />
          </div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'definitions.fields.nameAr' | transloco"
            for="termNameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field
              ><input matInput id="termNameAr" formControlName="nameAr" dir="rtl" lang="ar"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.nameEn' | transloco"
            for="termNameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field
              ><input matInput id="termNameEn" formControlName="nameEn" dir="ltr" lang="en"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.startDate' | transloco"
            for="termStart"
            [required]="true"
            [control]="form.controls.startDate"
          >
            <app-date-field
              inputId="termStart"
              formControlName="startDate"
              [min]="data.yearStart"
              [max]="data.yearEnd"
            />
          </app-form-field>
          <app-form-field
            [label]="'education.fields.endDate' | transloco"
            for="termEnd"
            [required]="true"
            [control]="form.controls.endDate"
          >
            <app-date-field
              inputId="termEnd"
              formControlName="endDate"
              [min]="data.yearStart"
              [max]="data.yearEnd"
            />
          </app-form-field>
          <app-form-field
            [label]="'education.fields.kind' | transloco"
            for="termKind"
            [control]="form.controls.kind"
          >
            <mat-form-field>
              <mat-select id="termKind" aria-labelledby="termKind-label" formControlName="kind">
                <mat-option value="Regular">{{
                  'education.terms.kinds.Regular' | transloco
                }}</mat-option>
                <mat-option value="Supplementary">{{
                  'education.terms.kinds.Supplementary' | transloco
                }}</mat-option>
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.sequence' | transloco"
            for="termSeq"
            [required]="true"
            [control]="form.controls.sequence"
          >
            <mat-form-field
              ><input matInput id="termSeq" type="number" min="1" formControlName="sequence"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.status' | transloco"
            for="termStatus"
            [control]="form.controls.status"
          >
            <mat-form-field>
              <mat-select
                id="termStatus"
                aria-labelledby="termStatus-label"
                formControlName="status"
              >
                @for (s of statuses; track s) {
                  <mat-option [value]="s">{{ 'education.status.' + s | transloco }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class TermDialog {
  protected readonly data = inject<TermDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TermDialog, TermItem>);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errorArgs = signal<Record<string, unknown>>({});
  protected readonly statuses: TermStatus[] = ['Planned', 'Active', 'Completed'];

  protected readonly form = new FormGroup({
    nameAr: new FormControl(this.data.term?.nameAr ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    nameEn: new FormControl(this.data.term?.nameEn ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    startDate: new FormControl(this.data.term?.startDate ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    endDate: new FormControl(this.data.term?.endDate ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    kind: new FormControl<TermKind>(this.data.term?.kind ?? 'Regular', { nonNullable: true }),
    sequence: new FormControl(this.data.term?.sequence ?? this.data.nextSequence, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    status: new FormControl<TermStatus>(this.data.term?.status ?? 'Planned', { nonNullable: true }),
  });

  constructor() {
    staysOpenWhile(() => this.saving());
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.data
      .save({
        ...v,
        nameAr: v.nameAr.trim(),
        nameEn: v.nameEn.trim(),
        sequence: Number(v.sequence),
      })
      .subscribe({
        next: (term) => this.ref.close(term),
        error: (e: ApiError) => {
          this.saving.set(false);
          const rest = e.code === 'validation.failed' ? applyDefinitionErrors(this.form, e) : [];
          if (e.code === 'education.terms.overlap') {
            this.form.controls.startDate.setErrors({
              api: { field: 'startDate', code: 'education.errors.terms.overlap' },
            });
            this.form.controls.endDate.setErrors({
              api: { field: 'endDate', code: 'education.errors.terms.overlap' },
            });
          }
          this.errorArgs.set(e.args ?? {});
          this.error.set(rest[0] ?? (e.code === 'validation.failed' ? null : inlineApiErrorKey(e)));
        },
      });
  }
}
