import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
import { WaitsDirective, staysOpenWhile } from '@shared';
import { CareTeamApi } from '../data-access/care-team.api';
import { CareTeamCandidate, CareTeamPage, PersonRef } from '../data-access/models';
import { diagnosisErrorKey } from '../ui/diagnosis-ui';
import { StaffPicker } from './staff-picker';

export interface AddCareTeamMemberData {
  studentId: string;
  /** Anyone of the branch can be added. Otherwise only matching staff are offered. */
  anyone: boolean;
  /** Something is required, so that staff can match it or be outside specialization. */
  hasRequired: boolean;
}

/** Closes with the changed team and who was added, or with the error when the page behind is out of date. */
export type AddCareTeamMemberResult =
  { team: CareTeamPage; added: PersonRef } | { error: ApiError };

/** Adds someone of the student's branch to the care team. */
@Component({
  selector: 'app-add-care-team-member-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    StaffPicker,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.careTeam.add.title' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted intro">{{ 'diagnosis.careTeam.add.intro' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-staff-picker
        searchId="care-team-search"
        actionKey="diagnosis.careTeam.add.one"
        [find]="find"
        [matchingOnly]="!data.anyone"
        [hasRequired]="data.hasRequired"
        [busy]="busy()"
        (chosen)="add($event)"
      />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .intro {
      margin-block-start: 0;
    }
  `,
})
export class AddCareTeamMemberDialog {
  private readonly api = inject(CareTeamApi);
  private readonly ref =
    inject<MatDialogRef<AddCareTeamMemberDialog, AddCareTeamMemberResult>>(MatDialogRef);
  protected readonly data = inject<AddCareTeamMemberData>(MAT_DIALOG_DATA);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly find = (search: string) => this.api.candidates(this.data.studentId, search);

  constructor() {
    staysOpenWhile(() => this.busy());
  }

  protected add({ user }: CareTeamCandidate): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.add(this.data.studentId, user.id).subscribe({
      next: (team) => this.ref.close({ team, added: user }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.')) {
          // On the team already, moved to another branch, no longer matching: what is offered here is out of date.
          this.ref.close({ error: e });
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
