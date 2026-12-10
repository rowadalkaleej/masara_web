import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import {
  EVALUATION_TYPES,
  EvaluationListItem,
  EvaluationType,
  StudentRights,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DIALOG, DX_STYLES, DxStatusTag, diagnosisErrorKey } from '../ui/diagnosis-ui';

/** The student's evaluations (W5): list with progress, and "start evaluation" for a supervisor. */
@Component({
  selector: 'app-dx-evaluations-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, RouterLink, AppDatePipe, DxStatusTag, MatButton, MatIcon],
  template: `
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">{{ 'diagnosis.evaluations.title' | transloco }}</h3>
        <span class="spacer"></span>
        @if (rights().canManageEvaluations) {
          <button matButton="outlined" type="button" (click)="start()">
            <mat-icon svgIcon="playlist_add_check" />
            {{ 'diagnosis.evaluations.start' | transloco }}
          </button>
        }
      </div>
      @if (items().length) {
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col">{{ 'diagnosis.evaluations.type' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.evaluations.startedAt' | transloco }}</th>
                <th scope="col" class="num">{{ 'diagnosis.evaluations.sections' | transloco }}</th>
                <th scope="col" class="num">
                  {{ 'diagnosis.evaluations.weakPoints' | transloco }}
                </th>
                <th scope="col" style="inline-size: 8rem">
                  {{ 'diagnosis.fields.status' | transloco }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (e of items(); track e.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/diagnosis/evaluations', e.id]">{{
                      'diagnosis.evaluationTypes.' + e.type | transloco
                    }}</a>
                  </td>
                  <td>{{ e.startedAt | appDate }}</td>
                  <td class="num">{{ e.submittedSections }} / {{ e.sectionCount }}</td>
                  <td class="num">{{ e.weakCount }}</td>
                  <td><app-dx-status [status]="e.status" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="muted">{{ 'diagnosis.evaluations.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: [DX_STYLES],
})
export class EvaluationsCard {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  readonly studentId = input.required<string>();
  readonly rights = input.required<StudentRights>();
  protected readonly items = signal<EvaluationListItem[]>([]);

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() =>
        this.api.evaluations(id).subscribe({
          next: (x) => this.items.set(x),
          error: () => this.items.set([]),
        }),
      );
    });
  }

  protected start(): void {
    const hasApproved = this.items().some((e) => e.status === 'Approved');
    const ref = this.dialog.open(StartEvaluationDialog, { ...DIALOG, data: hasApproved });
    ref.afterClosed().subscribe((r?: { type: EvaluationType; reason: string }) => {
      if (!r) return;
      this.api.startEvaluation(this.studentId(), r.type, r.reason || null).subscribe({
        next: (e) => void this.router.navigate(['/diagnosis/evaluations', e.id]),
        error: (e: ApiError) => {
          const key = diagnosisErrorKey(e);
          if (key) this.notifications.error(key);
        },
      });
    });
  }
}

/** Picks the type of a new evaluation: Initial first; Periodic and Final need an approved one before (E5). */
@Component({
  selector: 'app-dx-start-evaluation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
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
    <h2 mat-dialog-title>{{ 'diagnosis.evaluations.start' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'diagnosis.evaluations.startHint' | transloco }}</p>
      <div class="stack">
        <span class="filter-label" id="ev-type">{{
          'diagnosis.evaluations.type' | transloco
        }}</span>
        <mat-form-field>
          <mat-select aria-labelledby="ev-type" [(ngModel)]="type">
            @for (t of types; track t) {
              <mat-option [value]="t" [disabled]="t !== 'Initial' && !hasApproved">{{
                'diagnosis.evaluationTypes.' + t | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <label class="filter-label" for="ev-reason">{{
          'diagnosis.common.reason' | transloco
        }}</label>
        <mat-form-field>
          <textarea
            matInput
            id="ev-reason"
            rows="2"
            maxlength="1000"
            [(ngModel)]="reason"
          ></textarea>
        </mat-form-field>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button matButton="filled" type="button" (click)="ref.close({ type, reason })">
        {{ 'diagnosis.evaluations.start' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class StartEvaluationDialog {
  protected readonly ref = inject(MatDialogRef<StartEvaluationDialog>);
  protected readonly types = EVALUATION_TYPES;
  protected readonly hasApproved = inject<boolean>(MAT_DIALOG_DATA);
  protected type: EvaluationType = this.hasApproved ? 'Periodic' : 'Initial';
  protected reason = '';
}
