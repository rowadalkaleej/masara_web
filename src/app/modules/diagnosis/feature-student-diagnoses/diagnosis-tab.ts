import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { provideTranslocoScope, TranslocoPipe } from '@jsverse/transloco';
import { StudentRights } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { CareTeamCard } from './care-team-card';
import { DiagnosesCard } from './diagnoses-card';
import { EvaluationsCard } from './evaluations-card';
import { ProfileCard } from './profile-card';

/**
 * The student file's "Diagnosis and evaluation" tab (W3–W5): the student's diagnoses, disability profile, care team
 * and evaluations. What shows follows the caller's rights for this student, which the API computes (R10, R12).
 */
@Component({
  selector: 'app-dx-student-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideTranslocoScope('diagnosis')],
  imports: [TranslocoPipe, DiagnosesCard, ProfileCard, CareTeamCard, EvaluationsCard],
  template: `
    @if (rights(); as r) {
      @if (r.canView) {
        <app-dx-diagnoses-card [studentId]="studentId()" [rights]="r" />
        @if (!r.limited) {
          <app-dx-profile-card [studentId]="studentId()" [rights]="r" />
        }
      }
      <app-dx-care-team-card [studentId]="studentId()" [rights]="r" />
      @if (r.canViewEvaluations || r.canFill || r.canManageEvaluations || r.canApprove) {
        <app-dx-evaluations-card [studentId]="studentId()" [rights]="r" />
      }
    } @else if (failed()) {
      <p class="muted">{{ 'diagnosis.tab.unavailable' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block: 16px;
    }
  `,
})
export class StudentDiagnosisTab {
  private readonly api = inject(DiagnosisApi);
  readonly studentId = input.required<string>();
  protected readonly rights = signal<StudentRights | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() =>
        this.api.rights(id).subscribe({
          next: (r) => this.rights.set(r),
          error: () => this.failed.set(true),
        }),
      );
    });
  }
}
