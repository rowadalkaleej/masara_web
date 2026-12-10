import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { Observable } from 'rxjs';
import { OUTCOMES, YearOutcome, YearResultItem, YearResults } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from './status-tag';
import { studentsErrorKey } from './student-ui';

export interface YearResultDialogData {
  year: YearResults;
  canApprove: boolean;
}

/**
 * The year's result for one enrolment: conduct, attendance note, outcome, session, note and issue date; the
 * totals are calculated from the approved marks. An approver approves, then publishes it to the parents (S16).
 */
@Component({
  selector: 'app-year-result-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    StatusTag,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ 'students.results.yearResult' | transloco }}
      @if (item(); as r) {
        <app-status-tag [status]="r.publishedAt ? 'Published' : r.status" />
      }
    </h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'students.results.conduct' | transloco"
            for="yr-conduct"
            [control]="form.controls.conductMark"
          >
            <mat-form-field>
              <input
                matInput
                id="yr-conduct"
                type="number"
                min="0"
                max="100"
                formControlName="conductMark"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'students.results.outcome' | transloco" for="yr-outcome">
            <mat-form-field>
              <mat-select
                id="yr-outcome"
                aria-labelledby="yr-outcome-label"
                formControlName="result"
              >
                <mat-option [value]="null">—</mat-option>
                @for (o of outcomes; track o) {
                  <mat-option [value]="o">{{ 'students.outcomes.' + o | transloco }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'students.results.session' | transloco"
            for="yr-session"
            [control]="form.controls.session"
          >
            <mat-form-field>
              <input
                matInput
                id="yr-session"
                type="number"
                min="1"
                max="2"
                formControlName="session"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'students.results.issuedOn' | transloco" for="yr-issued">
            <mat-form-field
              ><input matInput id="yr-issued" type="date" formControlName="issuedOn"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'students.results.attendanceNote' | transloco"
            for="yr-attendance"
          >
            <mat-form-field
              ><input matInput id="yr-attendance" formControlName="attendanceNote"
            /></mat-form-field>
          </app-form-field>
          <app-form-field [label]="'students.results.generalNote' | transloco" for="yr-note">
            <mat-form-field>
              <textarea matInput id="yr-note" rows="2" formControlName="generalNote"></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
        @if (data.canApprove && item()) {
          @if (item()!.status !== 'Approved') {
            <button matButton="outlined" type="button" (click)="act('approve')" [disabled]="busy()">
              {{ 'students.scores.approve' | transloco }}
            </button>
          } @else if (!item()!.publishedAt) {
            <button matButton="outlined" type="button" (click)="act('publish')" [disabled]="busy()">
              {{ 'students.scores.publish' | transloco }}
            </button>
          }
        }
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class YearResultDialog {
  private readonly api = inject(StudentsApi);
  protected readonly data = inject<YearResultDialogData>(MAT_DIALOG_DATA);
  protected readonly outcomes = OUTCOMES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly item = signal<YearResultItem | null>(this.data.year.result);

  protected readonly form = new FormGroup({
    conductMark: new FormControl<number | null>(this.item()?.conductMark ?? null, [
      Validators.min(0),
      Validators.max(100),
    ]),
    result: new FormControl<YearOutcome | null>(this.item()?.result ?? null),
    session: new FormControl<number | null>(this.item()?.session ?? null, [
      Validators.min(1),
      Validators.max(2),
    ]),
    issuedOn: new FormControl(this.item()?.issuedOn ?? '', { nonNullable: true }),
    attendanceNote: new FormControl(this.item()?.attendanceNote ?? '', { nonNullable: true }),
    generalNote: new FormControl(this.item()?.generalNote ?? '', { nonNullable: true }),
  });

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.run(
      this.api.saveYearResult(
        this.data.year.enrolmentId,
        {
          conductMark: v.conductMark,
          result: v.result,
          session: v.session,
          issuedOn: v.issuedOn || null,
          attendanceNote: v.attendanceNote.trim() || null,
          generalNote: v.generalNote.trim() || null,
        },
        this.item()?.version ?? null,
      ),
    );
  }

  protected act(action: 'approve' | 'publish'): void {
    this.run(this.api.yearResultAction(this.data.year.enrolmentId, action));
  }

  private run(request: Observable<YearResultItem>): void {
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: (r) => {
        this.busy.set(false);
        this.item.set(r);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(studentsErrorKey(e));
      },
    });
  }
}
