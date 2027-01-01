import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  LoadFailed,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { EMPTY, Observable, catchError, of, switchMap } from 'rxjs';
import { CareTeamApi } from '../data-access/care-team.api';
import { EducationalDiagnosis } from '../data-access/models';
import { SectionOption } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { StaffPicker } from '../feature-care-team/staff-picker';
import { diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

export interface PickSectionData {
  diagnosis: EducationalDiagnosis;
  /** Chosen from the start, while the catalog still offers it. */
  disciplineId?: string;
}

/** Closes with the changed diagnosis, or with the error when the page behind is out of date. */
export type PickSectionResult = { diagnosis: EducationalDiagnosis } | { error: ApiError };

/** Opens the dialog. Nothing comes out when it is closed without a choice. */
export function openPickSection(
  dialog: MatDialog,
  data: PickSectionData,
): Observable<PickSectionResult> {
  return dialog
    .open<PickSectionDialog, PickSectionData, PickSectionResult>(PickSectionDialog, {
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
      data,
    })
    .afterClosed()
    .pipe(switchMap((result) => (result ? of(result) : EMPTY)));
}

/**
 * Picks a diagnosis section by its discipline, and gives it to a staff member or keeps it for the Supervisors. The
 * disciplines linked to the student's medical diagnoses are suggested. A referral is free text, so it is linked to.
 */
@Component({
  selector: 'app-pick-section-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    FormField,
    LoadFailed,
    LocalNamePipe,
    StaffPicker,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatSelect,
    MatOption,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.pick.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (options(); as list) {
        @if (list.length) {
          <app-form-field
            [label]="'diagnosis.sections.discipline' | transloco"
            for="section-discipline"
            [required]="true"
            [hint]="'diagnosis.sections.pick.hint' | transloco"
            [control]="discipline"
          >
            <mat-form-field>
              <mat-select
                id="section-discipline"
                aria-labelledby="section-discipline-label"
                [formControl]="discipline"
              >
                @for (o of list; track o.discipline.id) {
                  <mat-option [value]="o.discipline.id">
                    <bdi>{{ o.discipline | localName }}</bdi>&ngsp;
                    @if (o.isSuggested) {
                      <span class="muted"
                        >· {{ 'diagnosis.sections.pick.suggested' | transloco }}</span
                      >
                    }
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          @if (diagnosis.referralId; as referralId) {
            <p>
              <!-- A new tab: what was chosen here stays. -->
              <a [routerLink]="['/diagnosis/referrals', referralId]" target="_blank">{{
                'diagnosis.sections.pick.referral' | transloco
              }}</a>
            </p>
          }
          <h3>{{ 'diagnosis.sections.give.title' | transloco }}</h3>
          <p class="muted">{{ 'diagnosis.sections.give.joins' | transloco }}</p>
          <p>
            <button matButton="outlined" type="button" [appWaits]="busy()" (click)="pick(null)">
              {{ 'diagnosis.sections.give.keep' | transloco }}
            </button>
          </p>
          <app-staff-picker
            searchId="section-staff-search"
            actionKey="diagnosis.sections.give.one"
            [find]="find"
            [hasRequired]="hasRequired()"
            [busy]="busy()"
            (chosen)="pick($event.user.id)"
          />
        } @else {
          <p class="muted" role="status">{{ 'diagnosis.sections.pick.none' | transloco }}</p>
        }
      } @else if (failed()) {
        <app-load-failed (retry)="load()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    p {
      margin: 8px 0;
    }
  `,
})
export class PickSectionDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref = inject<MatDialogRef<PickSectionDialog, PickSectionResult>>(MatDialogRef);
  private readonly data = inject<PickSectionData>(MAT_DIALOG_DATA);
  protected readonly diagnosis = this.data.diagnosis;

  protected readonly options = signal<SectionOption[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly discipline = new FormControl<string | null>(null, Validators.required);
  protected readonly find = (search: string) => this.api.assignees(this.diagnosis.id, search);
  /** Null until it is known, and when it could not be read. */
  protected readonly hasRequired = toSignal(
    inject(CareTeamApi)
      .hasRequiredSpecializations(this.diagnosis.student.id)
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  constructor() {
    staysOpenWhile(() => this.busy());
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.options(this.diagnosis.id).subscribe({
      next: (options) => {
        this.options.set(options);
        const { disciplineId } = this.data;
        if (disciplineId && options.some((o) => o.discipline.id === disciplineId)) {
          this.discipline.setValue(disciplineId);
        }
      },
      error: () => this.failed.set(true),
    });
  }

  protected pick(assigneeId: string | null): void {
    this.discipline.markAsTouched();
    const disciplineId = this.discipline.value;
    if (!disciplineId || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.pick(this.diagnosis, disciplineId, assigneeId).subscribe({
      next: (diagnosis) => this.ref.close({ diagnosis }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
