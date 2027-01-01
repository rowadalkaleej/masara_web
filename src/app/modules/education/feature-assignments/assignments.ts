import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
  DataTable,
  DataTableColumn,
  DefinitionApis,
  EmptyState,
  FormField,
  ListSelect,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  Tag,
  WaitsDirective,
  apiErrorKey,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  staysOpenWhile,
  TextLangDirective,
  named,
} from '@shared';
import { Observable, firstValueFrom, forkJoin, map } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import {
  AcademicYearItem,
  AssignmentKind,
  AssignmentRole,
  CoverageRow,
  CoverageTeacher,
  GradeSubjectTermItem,
  TeacherOption,
  TeachingAssignmentItem,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { groupNames, injectNameOf, partsOf, readDefinitionNames } from '../ui/branch-scope';
import { EDUCATION_ABOVE } from '../ui/pages-above';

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
  /** Edit: whose assignment it is. */
  teacher?: string;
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
    ListSelect,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ data.title }}
      @if (data.teacher) {
        · <bdi>{{ data.teacher }}</bdi>
      }
    </h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (!data.assignment) {
          <app-form-field
            [label]="'education.assignments.teacher' | transloco"
            for="a-teacher"
            [required]="true"
            [control]="form.controls.userId"
          >
            <app-list-select
              inputId="a-teacher"
              formControlName="userId"
              [list]="teachers"
              [idOf]="teacherId"
              [textOf]="teacherText"
              emptyKey="education.assignments.noTeachers"
            />
          </app-form-field>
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
                  <mat-option [value]="t.id"
                    ><bdi>{{ t | localName }}</bdi></mat-option
                  >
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
                <mat-option [value]="t.id"
                  ><bdi>{{ t | localName }}</bdi></mat-option
                >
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
          <button matButton type="button" class="danger" [appWaits]="saving()" (click)="remove()">
            {{ 'education.assignments.remove' | transloco }}
          </button>
        }
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="saving()">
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
  protected readonly teacherId = (t: TeacherOption) => t.userId;
  protected readonly teacherText = (t: TeacherOption) => {
    this.translations();
    const name = this.teacherName(t);
    return t.isSpecialized
      ? name
      : `${named(name)} · ${this.transloco.translate('education.assignments.outside')}`;
  };
  private readonly translations = translationChanges();

  constructor() {
    staysOpenWhile(() => this.saving());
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
    this.saving.set(true);
    this.error.set(null);
    this.api.deleteAssignment(this.data.branchId, a.id).subscribe({
      next: () => {
        this.notifications.success('education.assignments.removed');
        this.ref.close(true);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(inlineApiErrorKey(e));
      },
    });
  }
}

/** Copy the assignments that run to the end of the year to another year. */
@Component({
  selector: 'app-copy-assignments-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WaitsDirective,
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
    TextLangDirective,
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
            <mat-option [value]="y.id"
              ><bdi>{{ y | localName }}</bdi></mat-option
            >
          }
        </mat-select>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [appWaits]="false"
        [notNow]="!target() && 'education.groups.chooseTargetYear'"
        [mat-dialog-close]="target()"
      >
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
    ListSelect,
    DataTable,
    LoadFailed,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.assignments.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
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
        <app-list-select
          inputId="ta-year"
          [ngModel]="yearId()"
          (ngModelChange)="pickYear($event)"
          [list]="yearsWithTerms"
          [label]="'education.fields.academicYear' | transloco"
          [placeholder]="'common.choose' | transloco"
          emptyKey="education.assignments.noYear"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.term' | transloco
        }}</span>
        <app-list-select
          inputId="ta-term"
          [ngModel]="termId.value()"
          (ngModelChange)="termId.set($event)"
          [list]="yearTerms"
          [label]="'education.assignments.term' | transloco"
          [placeholder]="'common.choose' | transloco"
          emptyKey="education.gradeSubjects.noTerms"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.teacher' | transloco
        }}</span>
        <app-list-select
          [ngModel]="teacherFilter.value()"
          (ngModelChange)="teacherFilter.set($event)"
          [list]="teachers"
          [textOf]="teacherText"
          [label]="'education.assignments.teacher' | transloco"
          [allText]="'education.assignments.allTeachers' | transloco"
        />
      </div>
    </div>
    @if (calendar.failed()) {
      <app-load-failed (retry)="calendar.reload()" />
    } @else if (coverage.failed()) {
      <app-load-failed (retry)="coverage.reload()" />
    } @else if (coverage.value(); as c) {
      @if (parts.failed()) {
        <app-load-failed textKey="education.assignments.partFailed" (retry)="parts.reload()" />
      }
      @if (c.unassigned) {
        <div class="alert alert-warning" role="status">
          {{ 'education.assignments.unassigned' | transloco: { count: c.unassigned } }}
        </div>
      }
      @if (rows().length) {
        <app-data-table
          [name]="'education.assignments.title' | transloco"
          [columns]="columns()"
          [items]="rows()"
          [paginated]="false"
        >
          <ng-template #cell let-row let-column="column">
            @let r = asRow(row);
            @switch (column.field) {
              @case ('grade') {
                <bdi>{{ nameOf(grades, r.gradeId) }}</bdi>
              }
              @case ('subject') {
                @if (r.kind === 'ClassTeacher') {
                  <em>{{ 'education.assignments.kinds.ClassTeacher' | transloco }}</em>
                } @else {
                  <bdi>{{ nameOf(subjects, r.subjectId) }}</bdi>
                }
              }
              @case ('group') {
                <bdi>{{ groupName(r.groupId) }}</bdi>
              }
              @case ('lead') {
                @if (r.lead; as l) {
                  <button
                    type="button"
                    class="link"
                    [disabled]="!canManage()"
                    [attr.data-removes]="slotOf(r)"
                    [appWaits]="rereads() || assignments.loading()"
                    [notNow]="assignments.failed() && 'common.loadFailed'"
                    (click)="edit(l)"
                  >
                    <bdi>{{ personName(l) }}</bdi>
                  </button>
                  @if (!l.stillTeacher) {
                    <app-tag tone="waiting">{{
                      'education.assignments.needsTeacher' | transloco
                    }}</app-tag>
                  }
                } @else {
                  <app-tag tone="problem">{{ 'education.assignments.none' | transloco }}</app-tag>
                }
              }
              @case ('coTeachers') {
                @for (t of r.coTeachers; track t.assignmentId) {
                  <button
                    type="button"
                    class="link"
                    [disabled]="!canManage()"
                    [attr.data-removes]="slotOf(r)"
                    [appWaits]="rereads() || assignments.loading()"
                    [notNow]="assignments.failed() && 'common.loadFailed'"
                    (click)="edit(t)"
                  >
                    <bdi>{{ personName(t) }}</bdi>
                  </button>
                } @empty {
                  —
                }
              }
              @case ('actions') {
                @if (canTell(r)) {
                  <button
                    matIconButton
                    type="button"
                    data-after-removal="add"
                    [attr.data-removal-list]="slotOf(r)"
                    [appWaits]="rereads()"
                    (click)="assign(r)"
                    [attr.aria-label]="'education.assignments.assign' | transloco"
                  >
                    <mat-icon svgIcon="person_add" />
                  </button>
                }
              }
            }
          </ng-template>
        </app-data-table>
      } @else {
        <app-empty-state [title]="'education.assignments.empty' | transloco" />
      }
    } @else if (branch() && !calendar.loading() && !yearId()) {
      <app-empty-state [title]="'education.assignments.noYear' | transloco" />
    } @else if (branch()) {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .link {
      background: none;
      border: 0;
      padding: 0 4px 0 0;
      color: var(--mat-sys-primary);
      cursor: pointer;
      font: inherit;
      text-decoration: underline;
    }
    .link[aria-disabled] {
      cursor: default;
    }
    .link:disabled {
      color: inherit;
      cursor: default;
      text-decoration: none;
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
  private readonly translations = translationChanges();

  /** Query param: show only the rows of this teacher. */
  readonly teacher = input<string>();
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly branch = this.context.activeBranch;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.assignmentsManage));
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private readonly pickedYear = signal<string | null>(null);
  private readonly pickedTerm = signal<string | null>(null);
  private readonly pickedTeacher = signal<string | null | undefined>(undefined);

  protected readonly calendar = Loaded.now(() =>
    forkJoin({ years: this.api.years(), terms: this.api.gradeSubjectTerms() }),
  );
  private readonly years = computed(() => this.calendar.value()?.years ?? []);
  private readonly terms = computed(() => this.calendar.value()?.terms ?? []);
  protected readonly nameOf = injectNameOf();
  protected readonly grades = Loaded.now(() => readDefinitionNames(this.apis, 'education.grade'));
  protected readonly subjects = Loaded.now(() =>
    readDefinitionNames(this.apis, 'education.subject'),
  );

  protected readonly yearsWithTerms = this.calendar.map(({ years, terms }) => {
    const ids = new Set(terms.map((t) => t.academicYearId));
    return years.filter((y) => ids.has(y.id));
  });
  protected readonly yearId = computed(
    () => this.pickedYear() ?? defaultYearAndTerm(this.terms()).yearId,
  );
  protected readonly yearTerms = this.calendar.map(({ terms }) =>
    terms.filter((t) => t.academicYearId === this.yearId()),
  );
  protected readonly termId = {
    value: computed(() => {
      const picked = this.pickedTerm();
      const terms = this.yearTerms.value() ?? [];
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

  /** The branch and year that the page is about. */
  private about<T>(read: (branchId: string, academicYearId: string) => Observable<T> | null) {
    return Loaded.following(() => {
      const branchId = this.context.activeBranchId();
      const yearId = this.yearId();
      return branchId && yearId ? read(branchId, yearId) : null;
    });
  }

  /** The rows. What is read beside them only adds to them. */
  protected readonly coverage = this.about((branchId, yearId) =>
    this.api.coverage(branchId, yearId, this.termId.value()),
  );
  /** What the dialog changes: the coverage has neither the note, the last term nor the version. */
  protected readonly assignments = this.about((branchId, academicYearId) =>
    this.api.assignments(branchId, { academicYearId }),
  );
  protected readonly groups = this.about((branchId, academicYearId) =>
    this.auth.hasPermission(P.groupsView)
      ? this.api.allGroups(branchId, academicYearId).pipe(map(groupNames))
      : null,
  );
  protected readonly parts = partsOf(this.assignments, this.groups, this.grades, this.subjects);

  protected readonly teachers = this.assignments.map((assignments) => {
    const seen = new Map(
      assignments.map((a) => [
        a.userId,
        this.personName({ fullName: a.teacherName, fullNameEn: a.teacherNameEn }),
      ]),
    );
    return [...seen].map(([id, name]) => ({ id, name }));
  });
  /** After a save the rows and the assignments are what they were before, until both are read again. */
  protected readonly rereads = computed(
    () => this.coverage.loading() || (!!this.assignments.value() && this.assignments.loading()),
  );
  protected readonly teacherText = (teacher: { name: string }) => teacher.name;

  protected readonly rows = computed(() => {
    const rows = this.coverage.value()?.rows ?? [];
    const only = this.teacherFilter.value();
    return only
      ? rows.filter((r) => r.lead?.userId === only || r.coTeachers.some((t) => t.userId === only))
      : rows;
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'grade', header: t('education.fields.grade') },
      { field: 'subject', header: t('education.fields.subject') },
      { field: 'group', header: t('education.assignments.group') },
      { field: 'lead', header: t('education.assignments.roles.Lead') },
      { field: 'coTeachers', header: t('education.assignments.roles.CoTeacher') },
      ...(this.canManage()
        ? [{ field: 'actions', header: t('common.actions'), numeric: true }]
        : []),
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.coverage.value());
  }

  /** Tells the teachers of one row from those of the others. */
  protected slotOf(r: CoverageRow): string {
    return [r.kind, r.gradeSubjectId ?? r.gradeId, r.groupId].join();
  }

  /** The template of a cell does not know the type of its row. */
  protected readonly asRow = (row: CoverageRow) => row;

  protected pickYear(id: string): void {
    this.pickedYear.set(id);
    this.pickedTerm.set(null);
  }

  /** Whether the row says which slot it is: nobody is assigned to one that cannot be told apart. */
  protected canTell(r: CoverageRow): boolean {
    return !(
      (r.groupId && this.groups.failed()) ||
      this.grades.failed() ||
      (r.subjectId && this.subjects.failed())
    );
  }

  protected groupName(id: string | null): string {
    return id
      ? this.nameOf(this.groups, id)
      : this.transloco.translate('education.assignments.wholeGrade');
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
          terms: this.yearTerms.value() ?? [],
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
    if (await firstValueFrom(ref.afterClosed())) this.changed();
  }

  protected async edit(t: CoverageTeacher): Promise<void> {
    const branchId = this.context.activeBranchId();
    const yearId = this.yearId();
    const assignment = this.assignments.value()?.find((a) => a.id === t.assignmentId);
    if (!branchId || !yearId || !assignment || !this.canManage()) return;
    const ref = this.dialog.open<AssignmentDialog, AssignmentDialogData, boolean>(
      AssignmentDialog,
      {
        data: {
          branchId,
          academicYearId: yearId,
          terms: this.yearTerms.value() ?? [],
          title: this.transloco.translate('education.assignments.edit'),
          teacher: this.personName(t),
          assignment,
        },
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    if (await firstValueFrom(ref.afterClosed())) this.changed();
  }

  private changed(): void {
    this.coverage.reload();
    this.assignments.reload();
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
