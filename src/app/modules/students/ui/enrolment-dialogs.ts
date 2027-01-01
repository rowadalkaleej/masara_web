import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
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
import { ApiError, BranchContextService, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  ListSelect,
  Loaded,
  LocalNamePipe,
  applyDefinitionErrors,
  localName,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { StudentsApi } from '../data-access/students.api';
import {
  EnrolmentGroupOption,
  EnrolmentInput,
  EnrolmentItem,
  PreviousSchoolInput,
  PreviousSchoolItem,
  StudentInBranch,
  TermOption,
} from '../data-access/models';
import { studentsErrorKey } from './student-ui';

// ---------------------------------------------------------------- enrolment fields

export function enrolmentForm() {
  return new FormGroup({
    academicYearId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    groupId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    gradeId: new FormControl<string | null>(null, Validators.required),
    programId: new FormControl<string | null>(null),
    startTermId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    studySystem: new FormControl('', { nonNullable: true, validators: Validators.maxLength(50) }),
  });
}

export type EnrolmentForm = ReturnType<typeof enrolmentForm>;

export function enrolmentValue(form: EnrolmentForm): EnrolmentInput {
  const v = form.getRawValue();
  return {
    academicYearId: v.academicYearId || null,
    gradeId: v.gradeId,
    groupId: v.groupId || null,
    programId: v.programId,
    startTermId: v.startTermId || null,
    studySystem: v.studySystem.trim() || null,
  };
}

/** The regular terms of a year, for the term pickers; null while no year is chosen. */
export function termsOf(
  api: StudentsApi,
  yearId: string,
  branchId?: string,
): Observable<TermOption[]> | null {
  return yearId
    ? api.year(yearId, branchId).pipe(map((y) => y.terms.filter((t) => t.kind === 'Regular')))
    : null;
}

/**
 * Year, group (S11: required), grade and programme (taken from the group when it has them), starting term and
 * study system. Groups come from the branch's groups of that year with their capacity.
 */
@Component({
  selector: 'app-enrolment-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    DefinitionPicker,
    MatFormField,
    MatInput,
    ListSelect,
  ],
  template: `
    <div class="form-grid" [formGroup]="form()">
      <app-form-field
        [label]="'students.fields.year' | transloco"
        for="enrol-year"
        [required]="true"
        [control]="form().controls.academicYearId"
      >
        <app-list-select inputId="enrol-year" formControlName="academicYearId" [list]="years" />
      </app-form-field>
      <app-form-field
        [label]="'students.fields.group' | transloco"
        for="enrol-group"
        [required]="true"
        [control]="form().controls.groupId"
      >
        <app-list-select
          inputId="enrol-group"
          formControlName="groupId"
          [list]="groups"
          [textOf]="groupText"
          emptyKey="students.enrolment.noGroups"
          (chosen)="groupChosen($event)"
        />
      </app-form-field>
      <app-form-field
        [label]="'students.fields.grade' | transloco"
        for="enrol-grade"
        [required]="true"
        [control]="form().controls.gradeId"
      >
        <app-definition-picker
          inputId="enrol-grade"
          type="education.grade"
          formControlName="gradeId"
          [label]="'students.fields.grade' | transloco"
          [branchId]="branchId()"
        />
      </app-form-field>
      <app-form-field [label]="'students.fields.program' | transloco" for="enrol-program">
        <app-definition-picker
          inputId="enrol-program"
          type="education.program"
          formControlName="programId"
          [label]="'students.fields.program' | transloco"
          [branchId]="branchId()"
        />
      </app-form-field>
      <app-form-field
        [label]="'students.fields.startTerm' | transloco"
        for="enrol-term"
        [required]="true"
        [control]="form().controls.startTermId"
      >
        <app-list-select inputId="enrol-term" formControlName="startTermId" [list]="terms" />
      </app-form-field>
      <app-form-field [label]="'students.fields.studySystem' | transloco" for="enrol-system">
        <mat-form-field
          ><input matInput id="enrol-system" formControlName="studySystem"
        /></mat-form-field>
      </app-form-field>
    </div>
  `,
})
export class EnrolmentFields {
  private readonly api = inject(StudentsApi);
  private readonly language = inject(LanguageService);
  readonly form = input.required<EnrolmentForm>();
  readonly branchId = input.required<string>();

  protected readonly years = Loaded.following(() => this.api.years(this.branchId()));
  private readonly yearId = toSignal(
    toObservable(this.form).pipe(
      switchMap((f) =>
        f.controls.academicYearId.valueChanges.pipe(startWith(f.controls.academicYearId.value)),
      ),
    ),
    { initialValue: '' },
  );
  protected readonly groups = Loaded.following(() => {
    const [branchId, yearId] = [this.branchId(), this.yearId()];
    return branchId && yearId ? this.api.enrolmentGroups(branchId, yearId) : null;
  });
  protected readonly groupText = (g: EnrolmentGroupOption) =>
    `${localName(this.language.code(), g.nameAr, g.nameEn)} (${g.enrolled}/${g.capacity})`;
  protected readonly terms = Loaded.following(() =>
    termsOf(this.api, this.yearId(), this.branchId()),
  );

  constructor() {
    // The active year is the usual choice.
    effect(() => {
      const f = this.form();
      const active = this.years.value()?.find((y) => y.status === 'Active');
      if (active && !f.controls.academicYearId.value) f.controls.academicYearId.setValue(active.id);
    });
    effect(() => {
      const f = this.form();
      const terms = this.terms.value() ?? [];
      const first = terms.find((t) => t.status === 'Active') ?? terms[0];
      if (first && !terms.some((t) => t.id === f.controls.startTermId.value)) {
        f.controls.startTermId.setValue(first.id);
      }
    });
  }

  protected groupChosen(g: EnrolmentGroupOption): void {
    if (g.gradeId) this.form().controls.gradeId.setValue(g.gradeId);
    if (g.programId) this.form().controls.programId.setValue(g.programId);
  }
}

// ---------------------------------------------------------------- enrolment dialogs

export type EnrolmentAction = 'enrol' | 'move' | 'withdraw' | 'transfer';

export interface EnrolmentDialogData {
  action: EnrolmentAction;
  student: StudentInBranch;
  enrolment?: EnrolmentItem;
}

/** Enrol, move to another group or grade, withdraw, or transfer to another branch (ST3; history kept). */
@Component({
  selector: 'app-enrolment-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalNamePipe,
    DefinitionPicker,
    EnrolmentFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatSelect,
    MatOption,
    MatButton,
    ListSelect,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.enrolment.actions.' + data.action | transloco }}</h2>
    <form (submit)="$event.preventDefault(); submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @switch (data.action) {
          @case ('enrol') {
            <app-enrolment-fields [form]="enrol" [branchId]="data.student.branchId" />
          }
          @default {
            <div class="form-grid" [formGroup]="change">
              @if (data.action === 'transfer') {
                <app-form-field
                  [label]="'students.enrolment.toBranch' | transloco"
                  for="move-branch"
                  [required]="true"
                  [control]="change.controls.toBranchId"
                >
                  <mat-form-field>
                    <mat-select
                      id="move-branch"
                      aria-labelledby="move-branch-label"
                      formControlName="toBranchId"
                    >
                      @for (b of otherBranches(); track b.id) {
                        <mat-option [value]="b.id"
                          ><bdi>{{ b | localName }}</bdi></mat-option
                        >
                      }
                    </mat-select>
                  </mat-form-field>
                </app-form-field>
              }
              @if (data.action !== 'withdraw') {
                <app-form-field [label]="'students.fields.group' | transloco" for="move-group">
                  <mat-form-field>
                    <mat-select
                      id="move-group"
                      aria-labelledby="move-group-label"
                      formControlName="groupId"
                      (selectionChange)="groupChosen($event.value)"
                    >
                      <mat-option value="">—</mat-option>
                      @for (g of groups(); track g.id) {
                        <mat-option [value]="g.id"
                          ><bdi>{{ g | localName }}</bdi> ({{ g.enrolled }}/{{
                            g.capacity
                          }})</mat-option
                        >
                      }
                    </mat-select>
                  </mat-form-field>
                </app-form-field>
                <app-form-field [label]="'students.fields.grade' | transloco" for="move-grade">
                  <app-definition-picker
                    inputId="move-grade"
                    type="education.grade"
                    formControlName="gradeId"
                    [label]="'students.fields.grade' | transloco"
                    [branchId]="data.student.branchId"
                  />
                </app-form-field>
                <app-form-field [label]="'students.fields.program' | transloco" for="move-program">
                  <app-definition-picker
                    inputId="move-program"
                    type="education.program"
                    formControlName="programId"
                    [label]="'students.fields.program' | transloco"
                    [branchId]="data.student.branchId"
                  />
                </app-form-field>
              }
              <app-form-field
                [label]="
                  (data.action === 'withdraw'
                    ? 'students.enrolment.lastTerm'
                    : 'students.enrolment.fromTerm'
                  ) | transloco
                "
                for="move-term"
              >
                <app-list-select inputId="move-term" formControlName="termId" [list]="terms" />
              </app-form-field>
            </div>
          }
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class EnrolmentDialog {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  private readonly ref = inject(MatDialogRef<EnrolmentDialog, EnrolmentItem>);
  protected readonly data = inject<EnrolmentDialogData>(MAT_DIALOG_DATA);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly enrol = enrolmentForm();
  protected readonly change = new FormGroup({
    toBranchId: new FormControl('', { nonNullable: true }),
    groupId: new FormControl('', { nonNullable: true }),
    gradeId: new FormControl<string | null>(this.data.enrolment?.gradeId ?? null),
    programId: new FormControl<string | null>(this.data.enrolment?.programId ?? null),
    termId: new FormControl('', { nonNullable: true }),
  });
  protected readonly otherBranches = computed(() =>
    this.context.branches().filter((b) => b.id !== this.data.student.branchId),
  );
  private readonly toBranch = toSignal(this.change.controls.toBranchId.valueChanges, {
    initialValue: '',
  });
  protected readonly groups = toSignal(
    toObservable(
      computed(() =>
        this.data.action === 'transfer' ? this.toBranch() : this.data.student.branchId,
      ),
    ).pipe(
      switchMap((branchId) =>
        branchId && this.data.enrolment
          ? this.api
              .enrolmentGroups(branchId, this.data.enrolment.academicYearId)
              .pipe(catchError(() => of([] as EnrolmentGroupOption[])))
          : of([] as EnrolmentGroupOption[]),
      ),
    ),
    { initialValue: [] as EnrolmentGroupOption[] },
  );
  protected readonly terms = Loaded.following(() =>
    termsOf(this.api, this.data.enrolment?.academicYearId ?? '', this.data.student.branchId),
  );

  constructor() {
    staysOpenWhile(() => this.busy());
    effect(() => {
      const terms = this.terms.value() ?? [];
      const t = terms.find((x) => x.status === 'Active') ?? terms[0];
      if (t && !this.change.controls.termId.value) this.change.controls.termId.setValue(t.id);
    });
  }

  protected groupChosen(id: string): void {
    const g = this.groups().find((x) => x.id === id);
    if (g?.gradeId) this.change.controls.gradeId.setValue(g.gradeId);
    if (g?.programId) this.change.controls.programId.setValue(g.programId);
  }

  protected submit(): void {
    const v = this.change.getRawValue();
    const e = this.data.enrolment;
    let request: Observable<EnrolmentItem>;
    switch (this.data.action) {
      case 'enrol':
        this.enrol.markAllAsTouched();
        if (this.enrol.invalid) return;
        request = this.api.enrol(this.data.student.id, enrolmentValue(this.enrol));
        break;
      case 'move':
        request = this.api.move(e!.id, {
          groupId: v.groupId || null,
          gradeId: v.gradeId,
          programId: v.programId,
          fromTermId: v.termId || null,
        });
        break;
      case 'withdraw':
        request = this.api.withdraw(e!.id, v.termId || null);
        break;
      case 'transfer':
        if (!v.toBranchId) {
          this.change.controls.toBranchId.markAsTouched();
          this.change.controls.toBranchId.setErrors({ required: true });
          return;
        }
        request = this.api.transfer(this.data.student.id, {
          toBranchId: v.toBranchId,
          fromTermId: v.termId || null,
          gradeId: v.gradeId,
          groupId: v.groupId || null,
          programId: v.programId,
        });
        break;
    }
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: (item) => this.ref.close(item),
      error: (err: ApiError) => {
        this.busy.set(false);
        this.error.set(
          err.code === 'validation.failed'
            ? (applyDefinitionErrors(this.enrol, err)[0] ?? 'validation.failed')
            : studentsErrorKey(err),
        );
      },
    });
  }
}

// ---------------------------------------------------------------- previous schools (F6)

export interface PreviousSchoolDialogData {
  item?: PreviousSchoolItem;
  save: (input: PreviousSchoolInput) => Observable<unknown>;
}

@Component({
  selector: 'app-previous-school-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{
        (data.item ? 'students.previousSchools.edit' : 'students.previousSchools.add') | transloco
      }}
      @if (data.item; as school) {
        · <bdi>{{ school.schoolName }}</bdi>
      }
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          @for (f of fields; track f) {
            <app-form-field
              [label]="'students.previousSchools.' + f | transloco"
              [for]="'school-' + f"
              [required]="f === 'schoolName'"
              [control]="form.controls[f]"
            >
              <mat-form-field>
                <input
                  matInput
                  [id]="'school-' + f"
                  [formControlName]="f"
                  [attr.type]="f === 'average' ? 'number' : null"
                  [attr.dir]="f === 'licenceNumber' || f === 'year' ? 'ltr' : null"
                />
              </mat-form-field>
            </app-form-field>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class PreviousSchoolDialog {
  private readonly ref = inject(MatDialogRef<PreviousSchoolDialog, boolean>);
  protected readonly data = inject<PreviousSchoolDialogData>(MAT_DIALOG_DATA);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fields = [
    'schoolName',
    'location',
    'curriculumType',
    'licenceNumber',
    'year',
    'lastGrade',
    'average',
  ] as const;
  protected readonly form = new FormGroup({
    schoolName: new FormControl(this.data.item?.schoolName ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    location: new FormControl(this.data.item?.location ?? '', { nonNullable: true }),
    curriculumType: new FormControl(this.data.item?.curriculumType ?? '', { nonNullable: true }),
    licenceNumber: new FormControl(this.data.item?.licenceNumber ?? '', { nonNullable: true }),
    year: new FormControl(this.data.item?.year ?? '', { nonNullable: true }),
    lastGrade: new FormControl(this.data.item?.lastGrade ?? '', { nonNullable: true }),
    average: new FormControl<number | null>(this.data.item?.average ?? null, [
      Validators.min(0),
      Validators.max(100),
    ]),
  });

  constructor() {
    staysOpenWhile(() => this.busy());
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const c = (s: string) => s.trim() || null;
    this.busy.set(true);
    this.data
      .save({
        schoolName: v.schoolName.trim(),
        location: c(v.location),
        curriculumType: c(v.curriculumType),
        licenceNumber: c(v.licenceNumber),
        year: c(v.year),
        lastGrade: c(v.lastGrade),
        average: v.average,
      })
      .subscribe({
        next: () => this.ref.close(true),
        error: (e: ApiError) => {
          this.busy.set(false);
          this.error.set(
            e.code === 'validation.failed'
              ? (applyDefinitionErrors(this.form, e)[0] ?? 'validation.failed')
              : studentsErrorKey(e),
          );
        },
      });
  }
}
