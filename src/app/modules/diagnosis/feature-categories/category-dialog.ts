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
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { CategoryInput, CategoryItem } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { diagnosisErrorKey } from '../ui/dx-ui';

export interface CategoryDialogData {
  /** The category to edit, or null to add one. */
  item: CategoryItem | null;
  /** Where a new category goes (null: at the top), shown read-only. */
  parentId: string | null;
  parentName: string | null;
}

/** Code pattern of the API: capital letters, digits and dashes. */
export const CODE_PATTERN = /^[A-Za-z0-9-]{1,30}$/;

/** Adds or edits a category. The code is set once; the parent changes only through "Move". */
@Component({
  selector: 'app-dx-category-dialog',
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
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.item ? 'diagnosis.categories.edit' : 'diagnosis.categories.add') | transloco }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p class="parent">
          {{ 'diagnosis.categories.parent' | transloco }}:
          <strong>{{ data.parentName ?? ('diagnosis.categories.top' | transloco) }}</strong>
        </p>
        <div class="form-grid">
          <app-form-field
            [label]="'diagnosis.fields.code' | transloco"
            for="cat-code"
            [required]="true"
            [control]="form.controls.code"
            [hint]="'diagnosis.fields.codeHint' | transloco"
          >
            <mat-form-field>
              <input matInput id="cat-code" formControlName="code" dir="ltr" maxlength="30" />
            </mat-form-field>
          </app-form-field>
          <span></span>
          <app-form-field
            [label]="'diagnosis.fields.nameAr' | transloco"
            for="cat-nameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field>
              <input matInput id="cat-nameAr" formControlName="nameAr" dir="rtl" maxlength="200" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.fields.nameEn' | transloco"
            for="cat-nameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field>
              <input matInput id="cat-nameEn" formControlName="nameEn" dir="ltr" maxlength="200" />
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'diagnosis.fields.descriptionAr' | transloco" for="cat-dAr">
            <mat-form-field>
              <textarea
                matInput
                id="cat-dAr"
                formControlName="descriptionAr"
                dir="rtl"
                rows="2"
                maxlength="2000"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'diagnosis.fields.descriptionEn' | transloco" for="cat-dEn">
            <mat-form-field>
              <textarea
                matInput
                id="cat-dEn"
                formControlName="descriptionEn"
                dir="ltr"
                rows="2"
                maxlength="2000"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .parent {
      margin-block: 0 12px;
      color: var(--color-text-muted);
    }
  `,
})
export class CategoryDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject(MatDialogRef<CategoryDialog, boolean>);
  protected readonly data = inject<CategoryDialogData>(MAT_DIALOG_DATA);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    code: new FormControl(this.data.item?.code ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(CODE_PATTERN)],
    }),
    nameAr: new FormControl(this.data.item?.nameAr ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    nameEn: new FormControl(this.data.item?.nameEn ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    descriptionAr: new FormControl<string | null>(this.data.item?.descriptionAr ?? null),
    descriptionEn: new FormControl<string | null>(this.data.item?.descriptionEn ?? null),
  });

  constructor() {
    if (this.data.item) this.form.controls.code.disable();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const input: CategoryInput = {
      ...v,
      code: v.code.trim().toUpperCase(),
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      descriptionAr: v.descriptionAr?.trim() || null,
      descriptionEn: v.descriptionEn?.trim() || null,
      parentId: this.data.item?.parentId ?? this.data.parentId,
    };
    this.busy.set(true);
    this.error.set(null);
    const call = this.data.item
      ? this.api.updateCategory(this.data.item, input)
      : this.api.createCategory(input);
    call.subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
