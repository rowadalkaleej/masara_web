import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionApis,
  EmptyState,
  FormField,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  PersonProfileFields,
  Skeleton,
  Tag,
  applyDefinitionErrors,
  inlineApiErrorKey,
  personProfileForm,
  personProfileValue,
  translationChanges,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { catchError, combineLatest, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import {
  AcademicYearItem,
  Page,
  TeacherDetails,
  TeacherItem,
  TeacherRef,
  TeacherSpecializationInput,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { definitionNames } from '../ui/branch-scope';
import { EDUCATION_ABOVE } from '../ui/pages-above';

const EMPTY: Page<TeacherItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/** Identity answers some teacher errors (the account part); their keys live in the Education scope. */
export function teacherErrorKey(e: ApiError): string | null {
  if (e.code.startsWith('identity.')) {
    return `education.teachers.identityErrors.${e.code.split('.').pop()}`;
  }
  return inlineApiErrorKey(e);
}

/** The subjects, grades and professional specializations of a teacher, edited together. */
function specializationForm() {
  return new FormGroup({
    subjectIds: new FormControl<string[]>([], { nonNullable: true }),
    primarySubjectId: new FormControl<string | null>(null),
    gradeIds: new FormControl<string[]>([], { nonNullable: true }),
    specializationIds: new FormControl<string[]>([], { nonNullable: true }),
  });
}

type SpecializationForm = ReturnType<typeof specializationForm>;

function specializationValue(form: SpecializationForm): TeacherSpecializationInput {
  const v = form.getRawValue();
  return {
    subjectIds: v.subjectIds,
    primarySubjectId:
      v.primarySubjectId && v.subjectIds.includes(v.primarySubjectId) ? v.primarySubjectId : null,
    gradeIds: v.gradeIds,
    specializationIds: v.specializationIds,
  };
}

/** The specialization fields; the main subject is picked among the chosen subjects. */
@Component({
  selector: 'app-teacher-specialization-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    DefinitionPicker,
    MatFormField,
    MatSelect,
    MatOption,
  ],
  template: `
    <div class="form-grid" [formGroup]="group()">
      <app-form-field
        [label]="'education.fields.subjects' | transloco"
        for="spec-subjects"
        [required]="true"
        [control]="group().controls.subjectIds"
      >
        <app-definition-picker
          inputId="spec-subjects"
          formControlName="subjectIds"
          type="education.subject"
          [multiple]="true"
          [label]="'education.fields.subjects' | transloco"
        />
      </app-form-field>
      <app-form-field
        [label]="'education.teachers.primarySubject' | transloco"
        for="spec-primary"
        [control]="group().controls.primarySubjectId"
      >
        <mat-form-field>
          <mat-select
            id="spec-primary"
            aria-labelledby="spec-primary-label"
            formControlName="primarySubjectId"
          >
            <mat-option [value]="null">—</mat-option>
            @for (s of subjectOptions(); track s.id) {
              <mat-option [value]="s.id">{{ s.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'education.fields.grades' | transloco"
        for="spec-grades"
        [required]="true"
        [hint]="'education.teachers.gradesHint' | transloco"
        [control]="group().controls.gradeIds"
      >
        <app-definition-picker
          inputId="spec-grades"
          formControlName="gradeIds"
          type="education.grade"
          [multiple]="true"
          [label]="'education.fields.grades' | transloco"
        />
      </app-form-field>
      <app-form-field
        [label]="'education.fields.specializations' | transloco"
        for="spec-specializations"
        [control]="group().controls.specializationIds"
      >
        <app-definition-picker
          inputId="spec-specializations"
          formControlName="specializationIds"
          type="catalog.specialization"
          [multiple]="true"
          [label]="'education.fields.specializations' | transloco"
        />
      </app-form-field>
    </div>
  `,
})
export class TeacherSpecializationFields {
  private readonly transloco = inject(TranslocoService);
  readonly group = input.required<SpecializationForm>();
  private readonly names = toSignal(definitionNames(inject(DefinitionApis), 'education.subject'), {
    initialValue: new Map(),
  });
  private readonly chosen = toSignal(
    toObservable(this.group).pipe(
      switchMap((g) =>
        g.controls.subjectIds.valueChanges.pipe(startWith(g.controls.subjectIds.value)),
      ),
    ),
    { initialValue: [] as string[] },
  );
  protected readonly subjectOptions = computed(() =>
    this.chosen().map((id) => {
      const row = this.names().get(id);
      const name = row ? (this.transloco.getActiveLang() === 'ar' ? row.nameAr : row.nameEn) : '…';
      return { id, name };
    }),
  );
}

/** Teachers of the active branch: users holding the teaching permission there, with their specialization. */
@Component({
  selector: 'app-teachers-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    Tag,
    LocalNamePipe,
    DefinitionPicker,
    MatButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
  ],
  template: `
    <app-page-header
      [title]="'education.teachers.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    >
      <div actions>
        @if (canManage() && branch()) {
          <a matButton="filled" routerLink="new">
            <mat-icon svgIcon="add" /> {{ 'education.teachers.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'education.teachers.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.fields.subject' | transloco
        }}</span>
        <app-definition-picker
          type="education.subject"
          inputId="filter-subject"
          [label]="'education.fields.subject' | transloco"
          [placeholder]="'definitions.list.any' | transloco"
          [ngModel]="subjectId()"
          (ngModelChange)="subjectId.set($event)"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.fields.grade' | transloco
        }}</span>
        <app-definition-picker
          type="education.grade"
          inputId="filter-grade"
          [label]="'education.fields.grade' | transloco"
          [placeholder]="'definitions.list.any' | transloco"
          [ngModel]="gradeId()"
          (ngModelChange)="gradeId.set($event)"
        />
      </div>
    </div>
    @if (failed()) {
      <app-load-failed (retry)="reload()" />
    } @else {
      <app-data-table
        [columns]="columns()"
        [items]="result().items"
        [totalCount]="result().totalCount"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="loading()"
        (pageChange)="paging.set($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              <a [routerLink]="row.userId">{{ personName(row) }}</a>
            }
            @case ('employeeCode') {
              <span dir="ltr" class="mono">{{ row.employeeCode ?? '—' }}</span>
            }
            @case ('subjects') {
              <span class="chips">
                @for (s of row.subjects; track s.id) {
                  <app-tag [tone]="s.id === row.primarySubjectId ? 'information' : 'neutral'">{{
                    s | localName
                  }}</app-tag>
                }
              </span>
            }
            @case ('grades') {
              <span class="chips">
                @for (g of row.grades; track g.id) {
                  <app-tag tone="neutral">{{ g | localName }}</app-tag>
                }
              </span>
            }
            @default {
              {{ row[column.field] }}
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'education.teachers.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    .chips {
      display: inline-flex;
      gap: 4px;
      flex-wrap: wrap;
    }
  `,
})
export class TeachersList {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly branch = this.context.activeBranch;
  protected readonly search = signal('');
  protected readonly subjectId = signal<string | null>(null);
  protected readonly gradeId = signal<string | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private readonly reloads = signal(0);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.teachersManage));
  private readonly translations = translationChanges();
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'employeeCode', header: t('profile.employeeCode'), width: '9rem' },
      { field: 'subjects', header: t('education.fields.subjects') },
      { field: 'grades', header: t('education.fields.grades') },
      { field: 'runningAssignments', header: t('education.teachers.running'), width: '8rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.search),
      toObservable(this.subjectId),
      toObservable(this.gradeId),
      toObservable(this.paging),
      toObservable(this.reloads),
    ]).pipe(
      debounceTime(250),
      switchMap(([branchId, search, subjectId, gradeId, paging]) => {
        this.failed.set(false);
        this.loading.set(!!branchId);
        if (!branchId) return of(EMPTY);
        return this.api
          .teachers(branchId, { search: search.trim(), subjectId, gradeId, ...paging })
          .pipe(
            catchError(() => {
              this.failed.set(true);
              return of(EMPTY);
            }),
            map((p) => {
              this.loading.set(false);
              return p;
            }),
          );
      }),
      startWith(EMPTY),
    ),
    { requireSync: true },
  );

  protected reload(): void {
    this.reloads.update((n) => n + 1);
  }

  protected personName(row: TeacherItem): string {
    return this.lang() === 'en' && row.fullNameEn ? row.fullNameEn : row.fullName;
  }
}

/**
 * A new teacher in one step: the user account (with the Teacher role in this branch and any others chosen), the shared
 * profile fields and the specialization. An email that already belongs to a user adds the role to that user.
 */
@Component({
  selector: 'app-teacher-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    PersonProfileFields,
    TeacherSpecializationFields,
    LocalNamePipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
  ],
  template: `
    <app-page-header [title]="'education.teachers.new' | transloco" [above]="above" />
    @if (created(); as c) {
      <section class="card" role="status">
        <h2 class="card-title">{{ 'education.teachers.created' | transloco }}</h2>
        @if (c.temporaryPassword) {
          <p>{{ 'education.teachers.temporaryPassword' | transloco }}</p>
          <p class="mono password" dir="ltr">{{ c.temporaryPassword }}</p>
        } @else {
          <p>{{ 'education.teachers.invited' | transloco: { email: c.email } }}</p>
        }
        <div class="form-actions">
          <a matButton="filled" [routerLink]="['/education/teachers', c.userId]">{{
            'education.teachers.open' | transloco
          }}</a>
        </div>
      </section>
    } @else {
      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p class="muted">{{ 'education.teachers.newHint' | transloco }}</p>
        <h2 class="card-title">{{ 'education.teachers.account' | transloco }}</h2>
        <div class="form-grid">
          <app-form-field
            [label]="'education.teachers.fullName' | transloco"
            for="fullName"
            [required]="true"
            [control]="form.controls.fullName"
          >
            <mat-form-field
              ><input matInput id="fullName" formControlName="fullName" autocomplete="off"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.teachers.email' | transloco"
            for="email"
            [required]="true"
            [control]="form.controls.email"
          >
            <mat-form-field
              ><input
                matInput
                id="email"
                type="email"
                formControlName="email"
                dir="ltr"
                autocomplete="off"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.teachers.phone' | transloco"
            for="phoneNumber"
            [control]="form.controls.phoneNumber"
          >
            <mat-form-field
              ><input matInput id="phoneNumber" formControlName="phoneNumber" dir="ltr"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.teachers.otherBranches' | transloco"
            for="otherBranchIds"
            [hint]="'education.teachers.otherBranchesHint' | transloco"
            [control]="form.controls.otherBranchIds"
          >
            <mat-form-field>
              <mat-select
                id="otherBranchIds"
                aria-labelledby="otherBranchIds-label"
                formControlName="otherBranchIds"
                multiple
              >
                @for (b of otherBranches(); track b.id) {
                  <mat-option [value]="b.id">{{ b | localName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        </div>
        <mat-checkbox formControlName="sendInvitation">{{
          'education.teachers.sendInvitation' | transloco
        }}</mat-checkbox>
        <h2 class="card-title">{{ 'profile.title' | transloco }}</h2>
        <app-person-profile-fields [group]="profile" />
        <h2 class="card-title">{{ 'education.teachers.specialization' | transloco }}</h2>
        <app-teacher-specialization-fields [group]="specialization" />
        <div class="form-actions">
          <a matButton routerLink="/education/teachers">{{ 'common.cancel' | transloco }}</a>
          <button matButton="filled" type="submit" [disabled]="saving()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    .password {
      font-size: 1.25rem;
      user-select: all;
    }
  `,
})
export class TeacherForm {
  private readonly api = inject(EducationApi);
  private readonly context = inject(BranchContextService);
  private readonly notifications = inject(NotificationService);
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.teachers.title', link: '/education/teachers' },
  ];

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly created = signal<TeacherDetails | null>(null);
  protected readonly otherBranches = computed(() =>
    this.context.branches().filter((b) => b.id !== this.context.activeBranchId()),
  );

  protected readonly form = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(256)],
    }),
    phoneNumber: new FormControl('', { nonNullable: true }),
    otherBranchIds: new FormControl<string[]>([], { nonNullable: true }),
    sendInvitation: new FormControl(true, { nonNullable: true }),
  });
  protected readonly profile = personProfileForm();
  protected readonly specialization = specializationForm();

  protected save(): void {
    this.form.markAllAsTouched();
    this.profile.markAllAsTouched();
    const branchId = this.context.activeBranchId();
    const spec = specializationValue(this.specialization);
    if (!spec.subjectIds.length || !spec.gradeIds.length) {
      this.error.set('education.errors.teachers.specialization_required');
      return;
    }
    if (this.form.invalid || this.profile.invalid || !branchId) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.api
      .createTeacher(branchId, {
        person: {
          fullName: v.fullName.trim(),
          email: v.email.trim(),
          phoneNumber: v.phoneNumber.trim() || null,
          preferredLanguage: null,
          ...personProfileValue(this.profile),
        },
        specialization: spec,
        otherBranchIds: v.otherBranchIds,
        sendInvitation: v.sendInvitation,
      })
      .subscribe({
        next: (t) => {
          this.saving.set(false);
          this.notifications.success('education.teachers.saved');
          this.created.set(t);
        },
        error: (e: ApiError) => {
          this.saving.set(false);
          if (e.code === 'validation.failed') {
            this.error.set(applyDefinitionErrors(this.form, e)[0] ?? 'validation.failed');
          } else {
            this.error.set(teacherErrorKey(e));
          }
        },
      });
  }
}

/** A teacher of the active branch: who they are, where they teach, their specialization and this year's work. */
@Component({
  selector: 'app-teacher-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    Tag,
    LocalNamePipe,
    TeacherSpecializationFields,
    LoadFailed,
    Skeleton,
    EmptyState,
    MatButton,
    MatIcon,
  ],
  template: `
    @if (teacher(); as t) {
      <app-page-header [title]="personName(t)" [subtitle]="t.email" [above]="above">
        <div actions class="actions">
          @if (canEditUser()) {
            <a matButton="outlined" [routerLink]="['/identity/users', t.userId]">
              <mat-icon svgIcon="person" /> {{ 'education.teachers.openUser' | transloco }}
            </a>
          }
          @if (canManage() && !editing()) {
            <button matButton="filled" type="button" (click)="edit(t)">
              <mat-icon svgIcon="edit" /> {{ 'education.teachers.editSpecialization' | transloco }}
            </button>
          }
        </div>
      </app-page-header>
      @if (!t.isActive) {
        <div class="alert alert-warning" role="status">
          {{ 'education.teachers.inactiveUser' | transloco }}
        </div>
      }
      <dl class="card fields">
        <dt>{{ 'profile.employeeCode' | transloco }}</dt>
        <dd class="mono">
          <bdi dir="ltr">{{ t.employeeCode ?? '—' }}</bdi>
        </dd>
        <dt>{{ 'education.teachers.branches' | transloco }}</dt>
        <dd>
          @for (b of t.branchIds; track b) {
            <app-tag tone="neutral">{{ branchName(b) }}</app-tag>
          }
        </dd>
        @if (!editing()) {
          <dt>{{ 'education.fields.subjects' | transloco }}</dt>
          <dd>
            @for (s of t.subjects; track s.id) {
              <app-tag [tone]="refTone(s, s.id === t.primarySubjectId)"
                >{{ s | localName }}
                @if (s.id === t.primarySubjectId) {
                  · {{ 'education.teachers.primary' | transloco }}
                }
                @if (!s.isActive) {
                  · {{ 'status.inactive' | transloco }}
                }
              </app-tag>
            } @empty {
              —
            }
          </dd>
          <dt>{{ 'education.fields.grades' | transloco }}</dt>
          <dd>
            @for (g of t.grades; track g.id) {
              <app-tag [tone]="refTone(g, false)">{{ g | localName }}</app-tag>
            } @empty {
              —
            }
          </dd>
          <dt>{{ 'education.fields.specializations' | transloco }}</dt>
          <dd>
            @for (s of t.specializations; track s.id) {
              <app-tag [tone]="refTone(s, false)">{{ s | localName }}</app-tag>
            } @empty {
              —
            }
          </dd>
        }
      </dl>
      @if (editing()) {
        <form class="card" (ngSubmit)="saveSpecialization(t)" novalidate>
          <h2 class="card-title">{{ 'education.teachers.specialization' | transloco }}</h2>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <app-teacher-specialization-fields [group]="form" />
          <div class="form-actions">
            <button matButton type="button" (click)="editing.set(false)">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [disabled]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      }
      <section class="card">
        <h2 class="card-title">{{ 'education.teachers.assignments' | transloco }}</h2>
        @if (canViewAssignments()) {
          <a [routerLink]="['/education/assignments']" [queryParams]="{ teacher: t.userId }">{{
            'education.teachers.openAssignments' | transloco
          }}</a>
        }
        <ul class="plain">
          @for (a of assignments(); track a.id) {
            <li>
              {{ 'education.assignments.kinds.' + a.kind | transloco }} ·
              {{ 'education.assignments.roles.' + a.role | transloco }}
              @if (!a.isRunning) {
                <app-tag tone="neutral">{{ 'education.assignments.ended' | transloco }}</app-tag>
              }
            </li>
          } @empty {
            <li class="muted">{{ 'education.teachers.noAssignments' | transloco }}</li>
          }
        </ul>
      </section>
    } @else if (failed()) {
      <app-load-failed (retry)="tryAgain()" />
    } @else if (branchId()) {
      <app-skeleton kind="form" />
    } @else {
      <app-empty-state [title]="'education.noBranch' | transloco" />
    }
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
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
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .plain {
      list-style: none;
      padding: 0;
      margin: 8px 0 0;
      display: grid;
      gap: 4px;
    }
  `,
})
export class TeacherDetailsPage {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.teachers.title', link: '/education/teachers' },
  ];
  private readonly reload = signal(0);
  protected readonly failed = signal(false);
  protected readonly branchId = this.context.activeBranchId;
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = specializationForm();
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly canManage = computed(() => this.auth.hasPermission(P.teachersManage));
  protected readonly canViewAssignments = computed(() =>
    this.auth.hasPermission(P.assignmentsView),
  );
  protected readonly canEditUser = computed(() => this.auth.hasPermission('identity.users.view'));

  protected readonly teacher = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.context.activeBranchId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, branchId]) => {
        this.failed.set(false);
        if (!branchId) return of(null);
        return this.api.teacher(branchId, id).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        );
      }),
    ),
    { initialValue: null },
  );

  protected readonly assignments = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.context.activeBranchId)]).pipe(
      switchMap(([id, branchId]) =>
        branchId && this.auth.hasPermission(P.assignmentsView)
          ? this.api.assignments(branchId, { userId: id }).pipe(catchError(() => of([])))
          : of([]),
      ),
    ),
    { initialValue: [] },
  );

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as AcademicYearItem[]))),
    { initialValue: [] as AcademicYearItem[] },
  );

  protected tryAgain(): void {
    this.reload.update((n) => n + 1);
  }

  protected personName(t: TeacherDetails): string {
    return this.lang() === 'en' && t.fullNameEn ? t.fullNameEn : t.fullName;
  }

  protected branchName(id: string): string {
    const b = this.context.branches().find((x) => x.id === id);
    return b ? (this.lang() === 'ar' ? b.nameAr : b.nameEn) : '…';
  }

  protected refTone(r: TeacherRef, primary: boolean): 'information' | 'neutral' {
    return r.isActive && primary ? 'information' : 'neutral';
  }

  protected edit(t: TeacherDetails): void {
    this.form.reset({
      subjectIds: t.subjects.map((s) => s.id),
      primarySubjectId: t.primarySubjectId,
      gradeIds: t.grades.map((g) => g.id),
      specializationIds: t.specializations.map((s) => s.id),
    });
    this.error.set(null);
    this.editing.set(true);
  }

  protected saveSpecialization(t: TeacherDetails): void {
    const branchId = this.context.activeBranchId();
    if (!branchId) return;
    this.saving.set(true);
    this.api.setSpecialization(branchId, t.userId, specializationValue(this.form)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(false);
        this.notifications.success('education.teachers.saved');
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        if (e.status === 404) void this.router.navigate(['/education/teachers']);
        else this.error.set(teacherErrorKey(e));
      },
    });
  }
}
