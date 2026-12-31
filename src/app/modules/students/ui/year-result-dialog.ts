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
import { ApiError, NavBadgesService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DateField, FormField, WaitsDirective } from '@shared';
import { Observable, catchError, of } from 'rxjs';
import { OUTCOMES, YearOutcome, YearResultItem, YearResults } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from './status-tag';
import { studentsErrorKey } from './student-ui';

export interface YearResultDialogData {
  year: YearResults;
  /** Reads that year again, after somebody else changed its result. The API gives it to a branch through the file or through the list of a group. */
  readLatest: () => Observable<YearResults | undefined>;
}

/** What the form shows of a result. */
const valuesOf = (r: YearResultItem | null) => ({
  conductMark: r?.conductMark ?? null,
  result: r?.result ?? null,
  session: r?.session ?? null,
  issuedOn: r?.issuedOn ?? '',
  attendanceNote: r?.attendanceNote ?? '',
  generalNote: r?.generalNote ?? '',
});

/**
 * The year's result for one enrolment: conduct, attendance note, outcome, session, note and issue date; the
 * totals are calculated from the approved marks. It is saved, approved and then published to the parents (S16), each by who may approve
 * results: open it for them alone.
 */
@Component({
  selector: 'app-year-result-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DateField,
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
    WaitsDirective,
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
            <app-date-field inputId="yr-issued" formControlName="issuedOn" />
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
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.close' | transloco }}
        </button>
        @if (item(); as r) {
          @if (r.status !== 'Approved') {
            <button matButton="outlined" type="button" (click)="act('approve')" [appWaits]="busy()">
              {{ 'students.scores.approve' | transloco }}
            </button>
          } @else if (!r.publishedAt) {
            <button matButton="outlined" type="button" (click)="act('publish')" [appWaits]="busy()">
              {{ 'students.scores.publish' | transloco }}
            </button>
          }
        }
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class YearResultDialog {
  private readonly api = inject(StudentsApi);
  private readonly ref = inject<MatDialogRef<YearResultDialog>>(MatDialogRef);
  private readonly badges = inject(NavBadgesService);
  protected readonly data = inject<YearResultDialogData>(MAT_DIALOG_DATA);
  protected readonly outcomes = OUTCOMES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly item = signal<YearResultItem | null>(this.data.year.result);

  private readonly first = valuesOf(this.data.year.result);
  protected readonly form = new FormGroup({
    conductMark: new FormControl<number | null>(this.first.conductMark, [
      Validators.min(0),
      Validators.max(100),
    ]),
    result: new FormControl<YearOutcome | null>(this.first.result),
    session: new FormControl<number | null>(this.first.session, [
      Validators.min(1),
      Validators.max(2),
    ]),
    issuedOn: new FormControl(this.first.issuedOn, { nonNullable: true }),
    attendanceNote: new FormControl(this.first.attendanceNote, { nonNullable: true }),
    generalNote: new FormControl(this.first.generalNote, { nonNullable: true }),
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
    const item = this.item();
    if (!item) return;
    this.run(this.api.yearResultAction(this.data.year.enrolmentId, action, item.version));
  }

  private run(request: Observable<YearResultItem>): void {
    this.setBusy(true);
    this.error.set(null);
    request.subscribe({
      next: (r) => {
        this.setBusy(false);
        // The menu counts the results that wait for approval.
        if (r.status !== this.item()?.status) this.badges.refresh(true);
        this.show(r);
      },
      error: (e: ApiError) => {
        if (e.code === 'common.concurrency_conflict') {
          this.showLatest();
          return;
        }
        this.setBusy(false);
        this.error.set(studentsErrorKey(e));
      },
    });
  }

  /** Somebody else changed it: what they saved is shown before anything is done with it. Until it is, the version stays the old one, which the API refuses. */
  private showLatest(): void {
    this.data
      .readLatest()
      .pipe(catchError(() => of(undefined)))
      .subscribe((latest) => {
        this.setBusy(false);
        if (latest) this.show(latest.result);
        this.error.set(
          latest ? 'definitions.errors.concurrency_conflict' : 'errors.concurrencyConflict',
        );
      });
  }

  /** The form always has the values of the version that it is saved over. */
  private show(item: YearResultItem | null): void {
    this.item.set(item);
    this.form.reset(valuesOf(item));
  }

  /** Stays open while it is being saved, so that the page behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}
