import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors, WaitsDirective } from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { EducationApi } from '../data-access/education.api';
import { SpecialistItem } from '../data-access/models';
import { teacherErrorKey } from './teachers';

export interface SpecialistDialogData {
  branchId: string;
  specialist: SpecialistItem;
  /** Their name in the language of the page. */
  name: string;
}

/** Saved, or that the person is no longer a specialist of the branch. */
export type SpecialistDialogResult = 'saved' | 'gone';

/** The professional specializations of a specialist, replaced together. */
@Component({
  selector: 'app-specialist-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    DefinitionPicker,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'education.specialists.edit' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p>
          <bdi>{{ data.name }}</bdi>
        </p>
        <app-form-field
          [label]="'education.fields.specializations' | transloco"
          for="specialist-specializations"
          [control]="form.controls.specializationIds"
        >
          <app-definition-picker
            inputId="specialist-specializations"
            formControlName="specializationIds"
            type="catalog.specialization"
            [multiple]="true"
            [label]="'education.fields.specializations' | transloco"
          />
        </app-form-field>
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
export class SpecialistDialog {
  private readonly api = inject(EducationApi);
  private readonly ref =
    inject<MatDialogRef<SpecialistDialog, SpecialistDialogResult>>(MatDialogRef);
  protected readonly data = inject<SpecialistDialogData>(MAT_DIALOG_DATA);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    specializationIds: new FormControl(
      this.data.specialist.specializations.map((s) => s.id),
      { nonNullable: true },
    ),
  });

  protected submit(): void {
    if (this.saving()) return;
    this.busy(true);
    this.error.set(null);
    const { branchId, specialist } = this.data;
    this.api
      .setSpecialistSpecializations(
        branchId,
        specialist.userId,
        this.form.controls.specializationIds.value,
      )
      .subscribe({
        next: () => this.ref.close('saved'),
        error: (e: ApiError) => {
          if (e.code === 'education.specialists.not_found') {
            this.ref.close('gone');
            return;
          }
          this.busy(false);
          this.error.set(
            e.code === 'validation.failed'
              ? (applyDefinitionErrors(this.form, e)[0] ?? null)
              : teacherErrorKey(e),
          );
        },
      });
  }

  /** Stays open while it is being saved, so that the list behind it learns of it. */
  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
