import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, PageHeader, StudentAbovePipe } from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import {
  MedicalDiagnosisItem,
  ReDiagnosis,
  StudentDiagnosisPage,
  StudentFacts,
} from '../data-access/models';
import { DX_STYLES, DxNamePipe, DxStudentLinePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { CareTeamCard } from '../feature-care-team/care-team-card';
import { CurrentCategoryCard } from './current-category-card';
import { EducationalDiagnosesCard } from './educational-diagnoses-card';
import { MedicalDiagnosesCard } from './medical-diagnoses-card';
import { NewlyLinkedNote } from './newly-linked-note';
import { ReDiagnosisCard } from './re-diagnosis-card';
import { StudentFactsCard } from './student-facts-card';
import { WaitingUploadsCard } from './waiting-uploads-card';

/**
 * A student's diagnosis page: the current category and degree, the student-level facts, then one card per part of the
 * diagnosis. The API decides who reads it, and its `can…` answers who gets the buttons.
 */
@Component({
  selector: 'app-student-diagnosis-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButton,
    TranslocoPipe,
    PageHeader,
    StudentAbovePipe,
    LoadFailed,
    DxNamePipe,
    DxStudentLinePipe,
    CurrentCategoryCard,
    StudentFactsCard,
    CareTeamCard,
    WaitingUploadsCard,
    MedicalDiagnosesCard,
    NewlyLinkedNote,
    ReDiagnosisCard,
    EducationalDiagnosesCard,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.studentPage.title' | transloco"
      [subtitle]="page()?.student | dxStudentLine"
      [above]="page() ? (page()!.student.id | studentAbove: (page()!.student | dxName)) : []"
    >
      <div actions>
        @if (page(); as p) {
          <!-- Whoever reads this page reads the IEP. -->
          <a matButton="outlined" [routerLink]="['/iep/students', p.student.id]">{{
            'diagnosis.studentPage.iep' | transloco
          }}</a>
        }
      </div>
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (page(); as p) {
      <app-current-category-card [current]="p.current" />
      <app-student-facts-card
        class="block"
        [studentId]="p.student.id"
        [facts]="p.facts"
        [canEdit]="p.canEdit"
        (saved)="factsSaved($event)"
        (outdated)="outdated($event)"
      />
      <app-care-team-card
        class="block"
        [studentId]="p.student.id"
        [readAgainOn]="p.medicalDiagnoses"
        (outdated)="outdated($event)"
      />
      @if (p.canAcceptUploads) {
        <app-waiting-uploads-card
          [studentId]="p.student.id"
          [records]="p.medicalDiagnoses"
          (accepted)="uploadAccepted($event)"
          (outdated)="outdated($event)"
        />
      }
      <app-medical-diagnoses-card
        class="block"
        [studentId]="p.student.id"
        [records]="p.medicalDiagnoses"
        [canEdit]="p.canEdit"
        [canAdd]="p.canAdd"
        [canOpenFiles]="p.canOpenFiles"
        [canHide]="p.canHide"
        (added)="added($event)"
        (changed)="changed($event)"
        (outdated)="outdated($event)"
      />
      @if (p.canEdit) {
        <app-newly-linked-note [records]="p.medicalDiagnoses" [diagnoses]="list.diagnoses()" />
      }
      @if (p.reDiagnosis; as r) {
        <app-re-diagnosis-card
          class="block"
          [student]="p.student"
          [reDiagnosis]="r"
          [canEdit]="p.canEdit"
          (saved)="dueDateSaved($event)"
          (outdated)="outdated($event); list.reload()"
        />
      }
      <app-educational-diagnoses-card
        #list
        class="block"
        [studentId]="p.student.id"
        [latestApprovedId]="p.current?.educationalDiagnosisId ?? null"
      />
    } @else if (loading()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else if (!error()) {
      <app-load-failed (retry)="reload()" />
    }
  `,
  styles: [
    DX_STYLES,
    `
      .block {
        display: block;
        margin-block-start: 16px;
      }
    `,
  ],
})
export class StudentDiagnosisPageView {
  private readonly api = inject(DiagnosisApi);

  readonly studentId = input.required<string>();
  protected readonly page = signal<StudentDiagnosisPage | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(true);
  /** Loads the page again. The value is the message to keep on it: why it was out of date. */
  private readonly again = new Subject<string | null>();

  constructor() {
    merge(toObservable(this.studentId).pipe(map(() => null)), this.again)
      .pipe(
        switchMap((message) => {
          const id = this.studentId();
          if (this.page()?.student.id !== id) this.page.set(null);
          this.error.set(message);
          this.loading.set(true);
          return this.api.studentDiagnosis(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              this.page.set(null);
              this.error.set(diagnosisErrorKey(e));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        this.page.set(page);
      });
  }

  protected reload(): void {
    this.again.next(null);
  }

  protected outdated(error: ApiError): void {
    this.again.next(diagnosisErrorKey(error));
  }

  protected factsSaved(facts: StudentFacts): void {
    this.error.set(null);
    this.page.update((p) => p && { ...p, facts });
  }

  protected dueDateSaved(reDiagnosis: ReDiagnosis): void {
    this.error.set(null);
    this.page.update((p) => p && { ...p, reDiagnosis });
  }

  protected added(item: MedicalDiagnosisItem): void {
    this.error.set(null);
    this.page.update((p) => p && { ...p, medicalDiagnoses: [item, ...p.medicalDiagnoses] });
  }

  /** The file went to a record of the page, or to a new one. */
  protected uploadAccepted(item: MedicalDiagnosisItem): void {
    if (this.page()?.medicalDiagnoses.some((d) => d.id === item.id)) this.changed(item);
    else this.added(item);
  }

  protected changed(item: MedicalDiagnosisItem): void {
    this.error.set(null);
    this.page.update(
      (p) =>
        p && {
          ...p,
          medicalDiagnoses: p.medicalDiagnoses.map((d) => (d.id === item.id ? item : d)),
        },
    );
  }
}
