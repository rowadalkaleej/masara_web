import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatStep, MatStepper, MatStepperNext, MatStepperPrevious } from '@angular/material/stepper';
import { Router, RouterLink } from '@angular/router';
import { ApiError, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LocalNamePipe,
  PageHeader,
  Tag,
  applyDefinitionErrors,
  focusAfterRemoval,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { concat, concatMap, last, of, switchMap, toArray } from 'rxjs';
import { PreviousSchoolInput, STUDENT_NUMBER_PREFIX, StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import {
  EnrolmentFields,
  PreviousSchoolDialog,
  PreviousSchoolDialogData,
  enrolmentForm,
  enrolmentValue,
} from '../ui/enrolment-dialogs';
import { FamilyFields, familyForm, familyIsEmpty, familyValue } from '../ui/family-form';
import { GuardianDialog, GuardianDialogData, GuardianDraft } from '../ui/guardian-dialog';
import {
  StudentPersonalFields,
  requireArabicName,
  studentForm,
  studentValue,
} from '../ui/student-form';
import { studentsErrorKey } from '../ui/student-ui';
import { STUDENTS_ABOVE } from '../ui/pages-above';

/**
 * Register a student in six steps (frontend.md): student, parents, family and social research, previous schools,
 * enrolment, review. Nothing is saved until the last step; then the student is registered, the parents linked, the
 * family record filled, the previous schools added and the student enrolled, in that order.
 */
@Component({
  selector: 'app-register-student',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    Tag,
    LocalNamePipe,
    StudentPersonalFields,
    FamilyFields,
    EnrolmentFields,
    MatStepper,
    MatStep,
    MatStepperNext,
    MatStepperPrevious,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'students.register.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ''"
      [above]="above"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <mat-stepper class="card" [linear]="true" #stepper>
      <mat-step [stepControl]="student" [label]="'students.register.steps.student' | transloco">
        <app-student-personal-fields [form]="student" [numberPrefix]="prefix" />
        <div class="form-actions">
          <a matButton routerLink="/students">{{ 'common.cancel' | transloco }}</a>
          <button
            matButton="filled"
            matStepperNext
            type="button"
            (click)="student.markAllAsTouched()"
          >
            {{ 'students.register.next' | transloco }}
          </button>
        </div>
      </mat-step>

      <mat-step [label]="'students.register.steps.parents' | transloco">
        <p class="muted">{{ 'students.register.parentsHint' | transloco }}</p>
        <ul class="plain">
          @for (g of guardians(); track $index) {
            <li class="row">
              <strong
                ><bdi>{{ g.displayName }}</bdi></strong
              >
              <app-tag tone="neutral">{{
                'students.relations.' + g.link.relation | transloco
              }}</app-tag>
              @if (g.link.isPrimary) {
                <app-tag tone="information">{{
                  'students.guardians.isPrimary' | transloco
                }}</app-tag>
              }
              @if (g.link.hasAccess) {
                <app-tag tone="success">{{ 'students.guardians.hasAccess' | transloco }}</app-tag>
              }
              @if (g.userId) {
                <app-tag tone="information">{{
                  'students.guardians.existing' | transloco
                }}</app-tag>
              }
              <button
                matIconButton
                type="button"
                data-removes="guardians"
                (click)="removeGuardian($index)"
                [attr.aria-label]="('common.remove' | transloco) + ' · ' + g.displayName"
              >
                <mat-icon svgIcon="delete" />
              </button>
            </li>
          } @empty {
            <li class="muted">{{ 'students.guardians.none' | transloco }}</li>
          }
        </ul>
        @if (guardianError(); as e) {
          <div class="alert alert-warning" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-actions">
          <button
            matButton="outlined"
            type="button"
            data-after-removal="add"
            data-removal-list="guardians"
            (click)="addGuardian()"
          >
            <mat-icon svgIcon="person_add" /> {{ 'students.guardians.add' | transloco }}
          </button>
          <span class="grow"></span>
          <button matButton matStepperPrevious type="button">
            {{ 'students.register.back' | transloco }}
          </button>
          <button matButton="filled" type="button" (click)="parentsDone(stepper)">
            {{ 'students.register.next' | transloco }}
          </button>
        </div>
      </mat-step>

      <mat-step [stepControl]="family" [label]="'students.register.steps.family' | transloco">
        <p class="muted">{{ 'students.register.familyHint' | transloco }}</p>
        <app-family-fields [form]="family" />
        <div class="form-actions">
          <button matButton matStepperPrevious type="button">
            {{ 'students.register.back' | transloco }}
          </button>
          <button matButton="filled" matStepperNext type="button">
            {{ 'students.register.next' | transloco }}
          </button>
        </div>
      </mat-step>

      <mat-step [label]="'students.register.steps.previousSchools' | transloco">
        <ul class="plain">
          @for (s of schools(); track $index) {
            <li class="row">
              <strong
                ><bdi>{{ s.schoolName }}</bdi></strong
              >
              <span class="muted">{{ s.year ?? '—' }} · {{ s.average ?? '—' }}</span>
              <button
                matIconButton
                type="button"
                data-removes="schools"
                (click)="removeSchool($index)"
                [attr.aria-label]="('common.remove' | transloco) + ' · ' + s.schoolName"
              >
                <mat-icon svgIcon="delete" />
              </button>
            </li>
          } @empty {
            <li class="muted">{{ 'students.previousSchools.none' | transloco }}</li>
          }
        </ul>
        <div class="form-actions">
          <button
            matButton="outlined"
            type="button"
            data-after-removal="add"
            data-removal-list="schools"
            (click)="addSchool()"
          >
            <mat-icon svgIcon="add" /> {{ 'students.previousSchools.add' | transloco }}
          </button>
          <span class="grow"></span>
          <button matButton matStepperPrevious type="button">
            {{ 'students.register.back' | transloco }}
          </button>
          <button matButton="filled" matStepperNext type="button">
            {{ 'students.register.next' | transloco }}
          </button>
        </div>
      </mat-step>

      <mat-step [label]="'students.register.steps.enrolment' | transloco">
        <p class="muted">{{ 'students.register.enrolmentHint' | transloco }}</p>
        @if (branchId(); as b) {
          <app-enrolment-fields [form]="enrolment" [branchId]="b" />
        }
        <div class="form-actions">
          <button matButton matStepperPrevious type="button">
            {{ 'students.register.back' | transloco }}
          </button>
          <button matButton="filled" matStepperNext type="button">
            {{ 'students.register.next' | transloco }}
          </button>
        </div>
      </mat-step>

      <mat-step [label]="'students.register.steps.review' | transloco">
        <dl class="fields">
          <dt>{{ 'students.fields.name' | transloco }}</dt>
          <dd>
            <bdi>{{ previewName() }}</bdi>
          </dd>
          <dt>{{ 'students.fields.studentNumber' | transloco }}</dt>
          <dd class="mono">
            <bdi dir="ltr">{{ prefix }}{{ student.controls.idNumber.value }}</bdi>
          </dd>
          <dt>{{ 'students.register.steps.parents' | transloco }}</dt>
          <dd>{{ guardians().length }}</dd>
          <dt>{{ 'students.register.steps.previousSchools' | transloco }}</dt>
          <dd>{{ schools().length }}</dd>
          <dt>{{ 'students.register.steps.enrolment' | transloco }}</dt>
          <dd>
            {{
              (enrolment.valid ? 'students.register.willEnrol' : 'students.register.noEnrol')
                | transloco
            }}
          </dd>
        </dl>
        <div class="form-actions">
          <button matButton matStepperPrevious type="button">
            {{ 'students.register.back' | transloco }}
          </button>
          <button matButton="filled" type="button" [appWaits]="saving()" (click)="save()">
            {{ 'students.register.save' | transloco }}
          </button>
        </div>
      </mat-step>
    </mat-stepper>
  `,
  styles: `
    .plain {
      list-style: none;
      padding: 0;
      margin: 0 0 12px;
      display: grid;
      gap: 8px;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .grow {
      flex: 1;
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(9rem, 13rem) 1fr;
      gap: 8px 16px;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
  `,
})
export class RegisterStudent {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly above = [STUDENTS_ABOVE];

  protected readonly branch = this.context.activeBranch;
  protected readonly branchId = this.context.activeBranchId;
  protected readonly prefix = STUDENT_NUMBER_PREFIX;
  protected readonly student = studentForm();
  protected readonly family = familyForm();
  protected readonly enrolment = enrolmentForm();
  protected readonly guardians = signal<GuardianDraft[]>([]);
  protected readonly schools = signal<PreviousSchoolInput[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly guardianError = signal<string | null>(null);

  constructor() {
    requireArabicName(this.student);
    focusAfterRemoval(() => [this.guardians(), this.schools()]);
  }

  protected previewName(): string {
    const v = this.student.controls.nameAr.getRawValue();
    return [v.first, v.father, v.grandfather, v.family].filter((s) => s.trim()).join(' ');
  }

  protected addGuardian(): void {
    const branchId = this.branchId();
    if (!branchId) return;
    this.dialog
      .open<GuardianDialog, GuardianDialogData, boolean>(GuardianDialog, {
        width: '56rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          branchId,
          linkedUserIds: this.guardians()
            .map((g) => g.userId)
            .filter((id): id is string => !!id),
          save: (draft) => {
            this.guardians.update((list) => {
              const next = draft.link.isPrimary
                ? list.map((g) => ({ ...g, link: { ...g.link, isPrimary: false } }))
                : list;
              return [...next, draft];
            });
            return of(true);
          },
        },
      })
      .afterClosed()
      .subscribe(() => this.guardianError.set(null));
  }

  protected removeGuardian(index: number): void {
    this.guardians.update((list) => list.filter((_, i) => i !== index));
  }

  /** S6: exactly one primary guardian; the first one is made primary when none was chosen. */
  protected parentsDone(stepper: MatStepper): void {
    const list = this.guardians();
    if (!list.length) {
      this.guardianError.set('students.errors.guardians.primary_required');
      return;
    }
    if (!list.some((g) => g.link.isPrimary)) {
      this.guardians.set(list.map((g, i) => ({ ...g, link: { ...g.link, isPrimary: i === 0 } })));
    }
    this.guardianError.set(null);
    stepper.next();
  }

  protected addSchool(): void {
    this.dialog.open<PreviousSchoolDialog, PreviousSchoolDialogData, boolean>(
      PreviousSchoolDialog,
      {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          save: (input) => {
            this.schools.update((list) => [...list, input]);
            return of(true);
          },
        },
      },
    );
  }

  protected removeSchool(index: number): void {
    this.schools.update((list) => list.filter((_, i) => i !== index));
  }

  protected save(): void {
    const branchId = this.branchId();
    this.student.markAllAsTouched();
    if (!branchId || this.student.invalid) {
      this.error.set('students.register.fixStudent');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    let created: StudentDetails | null = null;
    // The guardians go with the registration (one transaction); the API links the primary one first.
    const guardians = this.guardians().map((g) => ({
      userId: g.userId,
      parent: g.userId ? null : g.parent,
      link: g.link,
    }));
    this.api
      .register(branchId, studentValue(this.student), null, guardians)
      .pipe(
        switchMap((s) => {
          created = s;
          const steps = this.schools().map((p) => this.api.addPreviousSchool(s.id, p));
          return steps.length ? concat(...steps).pipe(toArray()) : of([]);
        }),
        switchMap(() => this.api.student(created!.id)),
        switchMap((s) => {
          const input = familyValue(this.family);
          return s.familyId && !familyIsEmpty(input)
            ? this.api.family(s.familyId).pipe(concatMap((f) => this.api.updateFamily(f, input)))
            : of(null);
        }),
        switchMap(() =>
          this.enrolment.valid
            ? this.api.enrol(created!.id, enrolmentValue(this.enrolment))
            : of(null),
        ),
        last(),
      )
      .subscribe({
        next: () => {
          this.notifications.success('students.register.saved');
          void this.router.navigate(['/students', created!.id]);
        },
        error: (e: ApiError) => {
          this.saving.set(false);
          if (created) {
            // The student exists; what failed after it is finished from the file.
            this.notifications.warn('students.register.partlySaved');
            void this.router.navigate(['/students', created.id]);
            return;
          }
          if (e.code === 'validation.failed') {
            this.error.set(
              applyDefinitionErrors(this.student, e)[0] ?? 'students.register.fixStudent',
            );
          } else {
            this.error.set(studentsErrorKey(e));
          }
        },
      });
  }
}
