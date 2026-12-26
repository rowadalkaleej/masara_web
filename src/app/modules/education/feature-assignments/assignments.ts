import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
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
import { ApiError, AuthService, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionSummary,
  EmptyState,
  FormField,
  LocalNamePipe,
  PageHeader,
  Tag,
  apiErrorKey,
  inlineApiErrorKey,
} from '@shared';
import { catchError, combineLatest, firstValueFrom, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { Loaded } from '../data-access/loaded';
import {
  AcademicYearItem,
  AssignmentKind,
  AssignmentRole,
  CoverageRow,
  CoverageTeacher,
  GradeSubjectTermItem,
  GroupItem,
  TeacherOption,
  TeachingAssignmentItem,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { definitionNames } from '../ui/branch-scope';

/** The year whose term is current (else the first listed), and that term. */
export function defaultYearAndTerm(terms: GradeSubjectTermItem[]): {
  yearId: string | null;
  termId: string | null;
} {
  const current = terms.find((t) => t.isCurrent) ?? terms[0];
  return { yearId: current?.academicYearId ?? null, termId: current?.id ?? null };
}

export interface AssignmentDialogData {
  branchId: string;
  academicYearId: string;
  terms: GradeSubjectTermItem[];
  /** Create: the slot; edit: the assignment. */
  slot?: {
    kind: AssignmentKind;
    gradeSubjectId: string | null;
    gradeId: string | null;
    groupId: string | null;
    role: AssignmentRole;
    startTermId: string | null;
  };
  assignment?: TeachingAssignmentItem;
  title: string;
}

/** Assign a teacher to a slot, or change an assignment's role, note and last term. */
@Component({
  selector: 'app-assignment-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatSelect,
    MatOption,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (!data.assignment) {
          @let notice = noticeKey() | transloco;
          <app-form-field
            [label]="'education.assignments.teacher' | transloco"
            for="a-teacher"
            [required]="true"
            [control]="form.controls.userId"
          >
            <mat-form-field>
              <mat-select
                id="a-teacher"
                aria-labelledby="a-teacher-label"
                formControlName="userId"
                [placeholder]="notice"
              >
                <!-- By index, so that the first teacher takes over the option of the notice: when the active option of
                     an open list goes away, the arrow keys skip the first teacher. -->
                @for (t of options(); track $index) {
                  <mat-option [value]="t?.userId" [disabled]="!t">
                    @if (t) {
                      {{ teacherName(t) }}
                      @if (!t.isSpecialized) {
                        · {{ 'education.assignments.outside' | transloco }}
                      }
                    } @else {
                      {{ notice }}
                    }
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <span class="cdk-visually-hidden" role="status">{{ notice }}</span>
        } @else {
          <p>
            <strong>{{ data.assignment.teacherName }}</strong>
          </p>
        }
        <app-form-field
          [label]="'education.assignments.role' | transloco"
          for="a-role"
          [control]="form.controls.role"
        >
          <mat-form-field>
            <mat-select id="a-role" aria-labelledby="a-role-label" formControlName="role">
              <mat-option value="Lead">{{
                'education.assignments.roles.Lead' | transloco
              }}</mat-option>
              <mat-option value="CoTeacher">{{
                'education.assignments.roles.CoTeacher' | transloco
              }}</mat-option>
            </mat-select>
          </mat-form-field>
        </app-form-field>
        @if (!data.assignment) {
          <app-form-field
            [label]="'education.assignments.from' | transloco"
            for="a-start"
            [control]="form.controls.startTermId"
          >
            <mat-form-field>
              <mat-select
                id="a-start"
                aria-labelledby="a-start-label"
                formControlName="startTermId"
              >
                @for (t of data.terms; track t.id) {
                  <mat-option [value]="t.id">{{ t | localName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        }
        <app-form-field
          [label]="'education.assignments.until' | transloco"
          for="a-end"
          [hint]="'education.assignments.untilHint' | transloco"
          [control]="form.controls.endTermId"
        >
          <mat-form-field>
            <mat-select id="a-end" aria-labelledby="a-end-label" formControlName="endTermId">
              <mat-option [value]="null">{{
                'education.assignments.yearEnd' | transloco
              }}</mat-option>
              @for (t of data.terms; track t.id) {
                <mat-option [value]="t.id">{{ t | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.assignments.note' | transloco"
          for="a-note"
          [control]="form.controls.note"
        >
          <mat-form-field>
            <textarea matInput id="a-note" rows="2" formControlName="note"></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (data.assignment) {
          <button matButton type="button" class="danger" (click)="remove()">
            {{ 'education.assignments.remove' | transloco }}
          </button>
        }
        <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    form {
      min-inline-size: min(28rem, calc(100vw - 64px));
    }
  `,
})
export class AssignmentDialog {
  private readonly api = inject(EducationApi);
  private readonly ref = inject(MatDialogRef<AssignmentDialog, boolean>);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = inject<AssignmentDialogData>(MAT_DIALOG_DATA);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    userId: new FormControl<string | null>(null, this.data.assignment ? [] : [Validators.required]),
    role: new FormControl<AssignmentRole>(
      this.data.assignment?.role ?? this.data.slot?.role ?? 'Lead',
      {
        nonNullable: true,
      },
    ),
    startTermId: new FormControl<string | null>(this.data.slot?.startTermId ?? null),
    endTermId: new FormControl<string | null>(this.data.assignment?.endTermId ?? null),
    note: new FormControl(this.data.assignment?.note ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(300)],
    }),
  });

  protected readonly teachers = new Loaded(() =>
    this.api.teacherLookup(this.data.branchId, {
      gradeSubjectId: this.data.slot?.gradeSubjectId,
      gradeId: this.data.slot?.gradeSubjectId ? null : this.data.slot?.gradeId,
    }),
  );
  /** Why there is no teacher to choose; empty when there are teachers. */
  protected readonly noticeKey = computed(() => {
    if (this.teachers.loading()) return 'common.loading';
    if (this.teachers.failed()) return 'common.loadFailed';
    return this.teachers.value()?.length ? '' : 'education.assignments.noTeachers';
  });
  /** The teachers, or one entry for the notice: a mat-select without options does not open. */
  protected readonly options = computed<(TeacherOption | null)[]>(() =>
    this.noticeKey() ? [null] : this.teachers.value()!,
  );

  constructor() {
    if (!this.data.assignment) this.teachers.reload();
  }

  protected teacherName(t: TeacherOption): string {
    const name =
      this.transloco.getActiveLang() === 'en' && t.fullNameEn ? t.fullNameEn : t.fullName;
    return t.employeeCode ? `${name} (${t.employeeCode})` : name;
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const note = v.note.trim() || null;
    this.saving.set(true);
    this.error.set(null);
    const a = this.data.assignment;
    const request = a
      ? this.api
          .updateAssignment(this.data.branchId, a, { role: v.role, note, endTermId: v.endTermId })
          .pipe(map(() => [] as string[]))
      : this.api
          .createAssignment(this.data.branchId, {
            userId: v.userId!,
            academicYearId: this.data.academicYearId,
            kind: this.data.slot!.kind,
            gradeSubjectId: this.data.slot!.gradeSubjectId,
            groupId: this.data.slot!.groupId,
            role: v.role,
            startTermId: v.startTermId,
            endTermId: v.endTermId,
            note,
          })
          .pipe(map((r) => r.warnings));
    request.subscribe({
      next: (warnings) => {
        this.notifications.success('education.assignments.saved');
        for (const w of warnings) this.notifications.warn(apiErrorKey(w));
        this.ref.close(true);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(inlineApiErrorKey(e) ?? 'definitions.errors.concurrency_conflict');
      },
    });
  }

  protected remove(): void {
    const a = this.data.assignment;
    if (!a) return;
    this.api.deleteAssignment(this.data.branchId, a.id).subscribe({
      next: () => {
        this.notifications.success('education.assignments.removed');
        this.ref.close(true);
      },
      error: (e: ApiError) => this.error.set(inlineApiErrorKey(e)),
    });
  }
}

/** Copy the assignments that run to the end of the year to another year. */
@Component({
  selector: 'app-copy-assignments-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'education.assignments.copy' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'education.assignments.copyHint' | transloco }}</p>
      <mat-form-field class="full">
        <mat-select
          [ngModel]="target()"
          (ngModelChange)="target.set($event)"
          [placeholder]="'education.groups.targetYear' | transloco"
          [aria-label]="'education.groups.targetYear' | transloco"
        >
          @for (y of data.years; track y.id) {
            <mat-option [value]="y.id">{{ y | localName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button matButton="filled" type="button" [disabled]="!target()" [mat-dialog-close]="target()">
        {{ 'education.assignments.copy' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .full {
      inline-size: 100%;
    }
  `,
})
export class CopyAssignmentsDialog {
  protected readonly data = inject<{ years: AcademicYearItem[] }>(MAT_DIALOG_DATA);
  protected readonly target = signal<string | null>(null);
}

/**
 * Teaching assignments of the active branch (teachers plan WT3): every offered grade subject of the term for each
 * group, and each group's class teacher, with its lead and co-teachers. Empty slots are flagged.
 */
@Component({
  selector: 'app-teaching-assignments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    EmptyState,
    Tag,
    MatButton,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'education.assignments.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
    >
      <div actions>
        @if (canManage() && branch() && yearId()) {
          <button matButton="outlined" type="button" (click)="copy()">
            <mat-icon svgIcon="content_copy" /> {{ 'education.assignments.copy' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.fields.academicYear' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            data-testid="ta-year"
            [ngModel]="yearId()"
            (ngModelChange)="pickYear($event)"
            [aria-label]="'education.fields.academicYear' | transloco"
            [placeholder]="'education.fields.academicYear' | transloco"
          >
            @for (y of yearsWithTerms(); track y.id) {
              <mat-option [value]="y.id">{{ y | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.term' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="termId.value()"
            (ngModelChange)="termId.set($event)"
            [aria-label]="'education.assignments.term' | transloco"
            [placeholder]="'education.assignments.term' | transloco"
          >
            @for (t of yearTerms(); track t.id) {
              <mat-option [value]="t.id">{{ t | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.teacher' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="teacherFilter.value()"
            (ngModelChange)="teacherFilter.set($event)"
            [aria-label]="'education.assignments.teacher' | transloco"
            [placeholder]="'education.assignments.allTeachers' | transloco"
          >
            <mat-option [value]="null">{{
              'education.assignments.allTeachers' | transloco
            }}</mat-option>
            @for (t of teacherOptions(); track t.userId) {
              <mat-option [value]="t.userId">{{ t.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (coverage(); as c) {
      @if (c.unassigned) {
        <div class="alert alert-warning" role="status">
          {{ 'education.assignments.unassigned' | transloco: { count: c.unassigned } }}
        </div>
      }
      @if (rows().length) {
        <div class="card table-wrap">
          <table class="coverage">
            <thead>
              <tr>
                <th scope="col">{{ 'education.fields.grade' | transloco }}</th>
                <th scope="col">{{ 'education.fields.subject' | transloco }}</th>
                <th scope="col">{{ 'education.assignments.group' | transloco }}</th>
                <th scope="col">{{ 'education.assignments.roles.Lead' | transloco }}</th>
                <th scope="col">{{ 'education.assignments.roles.CoTeacher' | transloco }}</th>
                @if (canManage()) {
                  <th scope="col">
                    <span class="visually-hidden">{{ 'common.actions' | transloco }}</span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track $index) {
                <tr [class.empty]="!r.lead">
                  <td>{{ name(grades(), r.gradeId) }}</td>
                  <td>
                    @if (r.kind === 'ClassTeacher') {
                      <em>{{ 'education.assignments.kinds.ClassTeacher' | transloco }}</em>
                    } @else {
                      {{ name(subjects(), r.subjectId) }}
                    }
                  </td>
                  <td>{{ groupName(r.groupId) }}</td>
                  <td>
                    @if (r.lead; as l) {
                      <button
                        type="button"
                        class="link"
                        [disabled]="!canManage()"
                        (click)="edit(l)"
                      >
                        {{ personName(l) }}
                      </button>
                      @if (!l.stillTeacher) {
                        <app-tag tone="warning">{{
                          'education.assignments.needsTeacher' | transloco
                        }}</app-tag>
                      }
                    } @else {
                      <app-tag tone="danger">{{
                        'education.assignments.none' | transloco
                      }}</app-tag>
                    }
                  </td>
                  <td>
                    @for (t of r.coTeachers; track t.assignmentId) {
                      <button
                        type="button"
                        class="link"
                        [disabled]="!canManage()"
                        (click)="edit(t)"
                      >
                        {{ personName(t) }}
                      </button>
                    }
                  </td>
                  @if (canManage()) {
                    <td>
                      <button
                        matIconButton
                        type="button"
                        (click)="assign(r)"
                        [attr.aria-label]="'education.assignments.assign' | transloco"
                      >
                        <mat-icon svgIcon="person_add" />
                      </button>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty-state [title]="'education.assignments.empty' | transloco" />
      }
    } @else if (branch()) {
      <app-empty-state [title]="'education.assignments.noYear' | transloco" />
    }
  `,
  styles: `
    .table-wrap {
      overflow-x: auto;
      padding: 0;
    }
    .coverage {
      inline-size: 100%;
      border-collapse: collapse;
    }
    .coverage th,
    .coverage td {
      padding: 8px 12px;
      text-align: start;
      border-block-end: 1px solid var(--mat-sys-outline-variant);
      vertical-align: middle;
    }
    .coverage tr.empty td:first-child {
      border-inline-start: 3px solid var(--mat-sys-error);
    }
    .link {
      background: none;
      border: 0;
      padding: 0 4px 0 0;
      color: var(--mat-sys-primary);
      cursor: pointer;
      font: inherit;
      text-decoration: underline;
    }
    .link:disabled {
      color: inherit;
      cursor: default;
      text-decoration: none;
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class TeachingAssignmentsPage {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  /** Query param: show only the rows of this teacher. */
  readonly teacher = input<string>();

  protected readonly branch = this.context.activeBranch;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.assignmentsManage));
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private readonly reload = signal(0);
  private readonly pickedYear = signal<string | null>(null);
  private readonly pickedTerm = signal<string | null>(null);
  private readonly pickedTeacher = signal<string | null | undefined>(undefined);

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as AcademicYearItem[]))),
    { initialValue: [] as AcademicYearItem[] },
  );
  protected readonly terms = toSignal(
    this.api.gradeSubjectTerms().pipe(catchError(() => of([] as GradeSubjectTermItem[]))),
    { initialValue: [] as GradeSubjectTermItem[] },
  );
  protected readonly grades = toSignal(definitionNames(this.apis, 'education.grade'), {
    initialValue: new Map(),
  });
  protected readonly subjects = toSignal(definitionNames(this.apis, 'education.subject'), {
    initialValue: new Map(),
  });

  protected readonly yearsWithTerms = computed(() => {
    const ids = new Set(this.terms().map((t) => t.academicYearId));
    return this.years().filter((y) => ids.has(y.id));
  });
  protected readonly yearId = computed(
    () => this.pickedYear() ?? defaultYearAndTerm(this.terms()).yearId,
  );
  protected readonly yearTerms = computed(() =>
    this.terms().filter((t) => t.academicYearId === this.yearId()),
  );
  protected readonly termId = {
    value: computed(() => {
      const picked = this.pickedTerm();
      const terms = this.yearTerms();
      if (picked && terms.some((t) => t.id === picked)) return picked;
      return (terms.find((t) => t.isCurrent) ?? terms[0])?.id ?? null;
    }),
    set: (id: string | null) => this.pickedTerm.set(id),
  };
  protected readonly teacherFilter = {
    value: computed(() =>
      this.pickedTeacher() === undefined ? (this.teacher() ?? null) : this.pickedTeacher()!,
    ),
    set: (id: string | null) => this.pickedTeacher.set(id),
  };

  private readonly data = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.yearId),
      toObservable(this.termId.value),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([branchId, yearId, termId]) =>
        branchId && yearId
          ? combineLatest([
              this.api.coverage(branchId, yearId, termId).pipe(catchError(() => of(null))),
              this.api
                .assignments(branchId, { academicYearId: yearId })
                .pipe(catchError(() => of([]))),
              this.api.groups({ branchId, academicYearId: yearId, page: 1, pageSize: 200 }).pipe(
                map((p) => p.items),
                catchError(() => of([] as GroupItem[])),
              ),
            ])
          : of([null, [], []] as const),
      ),
    ),
    { initialValue: [null, [], []] as const },
  );

  protected readonly coverage = computed(() => this.data()[0]);
  private readonly assignments = computed(
    () => new Map((this.data()[1] as TeachingAssignmentItem[]).map((a) => [a.id, a])),
  );
  private readonly groups = computed(
    () => new Map((this.data()[2] as GroupItem[]).map((g) => [g.id, g])),
  );

  protected readonly teacherOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const a of this.assignments().values()) {
      if (!seen.has(a.userId))
        seen.set(
          a.userId,
          this.personName({ fullName: a.teacherName, fullNameEn: a.teacherNameEn }),
        );
    }
    return [...seen].map(([userId, name]) => ({ userId, name }));
  });

  protected readonly rows = computed(() => {
    const rows = this.coverage()?.rows ?? [];
    const only = this.teacherFilter.value();
    return only
      ? rows.filter((r) => r.lead?.userId === only || r.coTeachers.some((t) => t.userId === only))
      : rows;
  });

  protected pickYear(id: string): void {
    this.pickedYear.set(id);
    this.pickedTerm.set(null);
  }

  protected name(names: Map<string, DefinitionSummary>, id: string | null): string {
    const row = id ? names.get(id) : undefined;
    return row ? (this.lang() === 'ar' ? row.nameAr : row.nameEn) : '—';
  }

  protected groupName(id: string | null): string {
    if (!id) return this.transloco.translate('education.assignments.wholeGrade');
    const g = this.groups().get(id);
    return g ? `${g.code} · ${this.lang() === 'ar' ? g.nameAr : g.nameEn}` : '…';
  }

  protected personName(t: { fullName: string; fullNameEn: string | null }): string {
    return this.lang() === 'en' && t.fullNameEn ? t.fullNameEn : t.fullName;
  }

  protected async assign(r: CoverageRow): Promise<void> {
    const branchId = this.context.activeBranchId();
    const yearId = this.yearId();
    if (!branchId || !yearId) return;
    const ref = this.dialog.open<AssignmentDialog, AssignmentDialogData, boolean>(
      AssignmentDialog,
      {
        data: {
          branchId,
          academicYearId: yearId,
          terms: this.yearTerms(),
          title: this.transloco.translate('education.assignments.assign'),
          slot: {
            kind: r.kind,
            gradeSubjectId: r.gradeSubjectId,
            gradeId: r.gradeId,
            groupId: r.groupId,
            role: r.lead ? 'CoTeacher' : 'Lead',
            startTermId: this.termId.value(),
          },
        },
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    if (await firstValueFrom(ref.afterClosed())) this.reload.update((n) => n + 1);
  }

  protected async edit(t: CoverageTeacher): Promise<void> {
    const branchId = this.context.activeBranchId();
    const yearId = this.yearId();
    const assignment = this.assignments().get(t.assignmentId);
    if (!branchId || !yearId || !assignment || !this.canManage()) return;
    const ref = this.dialog.open<AssignmentDialog, AssignmentDialogData, boolean>(
      AssignmentDialog,
      {
        data: {
          branchId,
          academicYearId: yearId,
          terms: this.yearTerms(),
          title: this.transloco.translate('education.assignments.edit'),
          assignment,
        },
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    if (await firstValueFrom(ref.afterClosed())) this.reload.update((n) => n + 1);
  }

  protected async copy(): Promise<void> {
    const branchId = this.context.activeBranchId();
    const from = this.yearId();
    if (!branchId || !from) return;
    const ref = this.dialog.open<CopyAssignmentsDialog, { years: AcademicYearItem[] }, string>(
      CopyAssignmentsDialog,
      {
        data: { years: this.years().filter((y) => y.id !== from && y.status !== 'Archived') },
        width: '32rem',
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    const to = await firstValueFrom(ref.afterClosed());
    if (!to) return;
    this.api.copyAssignments(branchId, from, to).subscribe({
      next: (r) => {
        this.notifications.success('education.assignments.copied', {
          created: r.created,
          skipped: r.skipped.length,
        });
        this.pickYear(to);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key, e.args);
      },
    });
  }
}
