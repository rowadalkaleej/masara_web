import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApiError,
  AuthService,
  NotificationService,
  STUDENT_ACTIONS,
  STUDENT_FILE_TABS,
  STUDENT_LINKS,
  STUDENT_MARKS,
  StudentAction,
  StudentActionTarget,
  StudentMark,
  loadTexts,
} from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  AuditReferences,
  AuditTable,
  HijriPipe,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Tag,
  applyDefinitionErrors,
  namesOfBranches,
  namesOfList,
  Skeleton,
} from '@shared';
import { catchError, combineLatest, firstValueFrom, map, of, startWith, switchMap } from 'rxjs';
import {
  EnrolmentItem,
  GuardianItem,
  STUDENT_STATUSES,
  StudentDetails,
  StudentStatus,
} from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { ExtensionOutlet } from '../ui/extension-outlet';
import { IdChangeDialog } from '../ui/id-change-dialog';
import { StatusTag } from '../ui/status-tag';
import { StudentErasure } from '../ui/student-erasure';
import { StudentSuspension, Suspensions } from '../ui/student-suspension';
import {
  StudentPersonalFields,
  nationalityList,
  requireArabicName,
  resetStudentForm,
  studentForm,
  studentValue,
} from '../ui/student-form';
import { StudentPhoto } from '../ui/student-photo';
import { LocalPairPipe, StudentNamePipe, addressLine, studentsErrorKey } from '../ui/student-ui';
import {
  FileEnrolment,
  FileFamily,
  FileGrades,
  FilePreviousSchools,
  FileRelations,
  GuardianCard,
} from './file-tabs';

/**
 * The student file (frontend.md): a header with photo, names, number, status, branch and current group, and tabs
 * Overview, Personal, Family, Relations (managers), Enrolment, Subjects and grades, Previous schools and History.
 */
@Component({
  selector: 'app-student-file',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AuditTable,
    LoadFailed,
    ExtensionOutlet,
    LocalNamePipe,
    AppDatePipe,
    HijriPipe,
    StudentNamePipe,
    LocalPairPipe,
    StatusTag,
    StudentErasure,
    StudentSuspension,
    Suspensions,
    Tag,
    StudentPhoto,
    StudentPersonalFields,
    GuardianCard,
    FileFamily,
    FileRelations,
    FileEnrolment,
    FileGrades,
    FilePreviousSchools,
    MatTabGroup,
    MatTab,
    MatTabContent,
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    Skeleton,
  ],
  template: `
    @if (notFound()) {
      <div class="card">
        <p>{{ 'students.file.notFound' | transloco }}</p>
        <a routerLink="/students">{{ 'students.list.title' | transloco }}</a>
      </div>
    }
    @if (student(); as s) {
      <app-page-header
        [title]="s | studentName"
        [subtitle]="s.studentNumber"
        [above]="[{ labelKey: 'nav.students', link: '/students' }]"
      >
        <div actions class="actions">
          @for (l of extraLinks(); track l.key) {
            <a
              matButton="outlined"
              [routerLink]="l.route(s.id)"
              [queryParams]="l.queryParams?.(s.id)"
            >
              <mat-icon [svgIcon]="l.icon" /> {{ l.labelKey | transloco }}
            </a>
          }
          @for (a of extraActions(); track a.key) {
            <button matButton="outlined" type="button" (click)="openAction(a, s)">
              <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
            </button>
          }
          @if (canManage()) {
            <button matButton="outlined" type="button" [matMenuTriggerFor]="statusMenu">
              <mat-icon svgIcon="flag" /> {{ 'students.file.status' | transloco }}
            </button>
            <mat-menu #statusMenu="matMenu">
              @for (st of statuses(); track st) {
                <button
                  mat-menu-item
                  type="button"
                  [disabled]="st === s.status"
                  (click)="setStatus(s, st)"
                >
                  {{ 'students.statuses.' + st | transloco }}
                </button>
              }
            </mat-menu>
            <label matButton="outlined" class="file-button">
              <mat-icon svgIcon="photo_camera" /> {{ 'students.file.photo' | transloco }}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                (change)="upload(s, $event)"
              />
            </label>
          }
          <app-student-suspension
            [student]="s"
            [stands]="standing().length > 0"
            (changed)="refresh()"
          />
          @if (canChangeId()) {
            <button matButton="outlined" type="button" (click)="changeId(s)">
              <mat-icon svgIcon="badge" /> {{ 'students.idChange.title' | transloco }}
            </button>
          }
          @if (canAskErasure()) {
            <app-student-erasure [student]="s" />
          }
        </div>
      </app-page-header>
      <section class="card hero">
        <app-student-photo
          [studentId]="s.id"
          [hasPhoto]="s.hasPhoto"
          [version]="photoVersion()"
          [name]="s.fullNameAr"
          [alt]="'students.file.photoAlt' | transloco: { name: s.fullNameAr }"
          [size]="72"
        />
        <div class="hero-text">
          <div class="names">
            <strong>{{ s.fullNameAr }}</strong>
            @if (s.fullNameEn) {
              <span dir="ltr">{{ s.fullNameEn }}</span>
            }
          </div>
          <div class="meta">
            <app-status-tag [status]="s.status" />
            @if (s.leftAt) {
              <span
                >{{ 'students.file.leftOn' | transloco }}
                <bdi dir="ltr">{{ s.leftAt | appDate }}</bdi></span
              >
            }
            @for (m of extraMarks(); track m.key) {
              <app-tag tone="waiting">{{ m.labelKey | transloco }}</app-tag>
            }
            <span dir="ltr" class="mono">{{ s.studentNumber }}</span>
            @if (current(); as e) {
              <span
                >{{ e.branchName }} · {{ e | localPair: 'grade' }} ·
                {{ e | localPair: 'group' }}</span
              >
            }
          </div>
        </div>
      </section>
      @if (suspensions.failed()) {
        <app-load-failed (retry)="suspensions.reload()" />
      }
      @if (standing().length) {
        <app-suspensions [suspensions]="standing()" [isNotice]="true" />
      }

      <mat-tab-group [selectedIndex]="tab()" (selectedIndexChange)="tab.set($event)">
        <mat-tab [label]="'students.tabs.overview' | transloco">
          <div class="tab has-gap">
            <div class="cards has-gap">
              <section class="card">
                <h2 class="card-title">{{ 'students.overview.legalGuardian' | transloco }}</h2>
                @if (primary(); as g) {
                  <app-guardian-card [g]="g" [isSuspended]="standing().length > 0" />
                } @else {
                  <p class="muted">{{ 'students.guardians.none' | transloco }}</p>
                }
              </section>
              <section class="card">
                <h2 class="card-title">{{ 'students.overview.emergency' | transloco }}</h2>
                @for (g of emergency(); track g.userId) {
                  <app-guardian-card [g]="g" [isSuspended]="standing().length > 0" />
                } @empty {
                  <p class="muted">—</p>
                }
              </section>
              <section class="card">
                <h2 class="card-title">{{ 'students.overview.basics' | transloco }}</h2>
                <dl class="fields">
                  <dt>{{ 'students.fields.dateOfBirth' | transloco }}</dt>
                  <dd>{{ s.dateOfBirth | appDate }} · {{ s.dateOfBirth | hijri }}</dd>
                  <dt>{{ 'students.fields.nationality' | transloco }}</dt>
                  <dd>{{ (nationality(s.nationalityId) | localName) || '—' }}</dd>
                  <dt>{{ 'students.fields.idNumber' | transloco }}</dt>
                  <dd dir="ltr">{{ s.idNumber }}</dd>
                  <dt>{{ 'students.sections.address' | transloco }}</dt>
                  <dd>{{ line(s) }}</dd>
                </dl>
              </section>
            </div>
          </div>
        </mat-tab>
        <mat-tab [label]="'students.tabs.personal' | transloco">
          <div class="tab has-gap">
            <form class="card" (submit)="$event.preventDefault(); save(s)" novalidate>
              @if (error(); as e) {
                <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
              }
              @if (!canManage()) {
                <p class="muted">{{ 'students.file.readOnly' | transloco }}</p>
              }
              <app-student-personal-fields [form]="form" />
              @if (canManage()) {
                <div class="form-actions">
                  <button matButton type="button" (click)="reset(s)">
                    {{ 'common.cancel' | transloco }}
                  </button>
                  <button matButton="filled" type="submit" [disabled]="saving() || form.pristine">
                    {{ 'common.save' | transloco }}
                  </button>
                </div>
              }
            </form>
          </div>
        </mat-tab>
        <mat-tab [label]="'students.tabs.family' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap">
              <app-file-family
                [student]="s"
                [isSuspended]="standing().length > 0"
                (changed)="refresh()"
              />
            </div>
          </ng-template>
        </mat-tab>
        @if (canViewRelations()) {
          <mat-tab [label]="'students.tabs.relations' | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap">
                <app-file-relations [student]="s" [isSuspended]="standing().length > 0" />
              </div>
            </ng-template>
          </mat-tab>
        }
        <mat-tab [label]="'students.tabs.enrolment' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap">
              <app-file-enrolment [student]="s" (changed)="refresh()" />
            </div>
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'students.tabs.grades' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap"><app-file-grades [student]="s" /></div>
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'students.tabs.previousSchools' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap">
              <app-file-previous-schools [student]="s" (changed)="refresh()" />
            </div>
          </ng-template>
        </mat-tab>
        @for (t of extraTabs(); track t.labelKey) {
          <mat-tab [label]="t.labelKey | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap">
                <app-extension-outlet [load]="t.load" [scope]="t.scope" [studentId]="s.id" />
              </div>
            </ng-template>
          </mat-tab>
        }
        @if (canViewHistory()) {
          <mat-tab [label]="'students.tabs.history' | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap">
                <app-suspensions [suspensions]="suspensions.value() ?? []" />
                <app-audit-table [load]="history" [references]="references" />
              </div>
            </ng-template>
          </mat-tab>
        }
      </mat-tab-group>
    } @else if (!notFound()) {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .file-button {
      position: relative;
      cursor: pointer;
    }
    .file-button input {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
    }
    .hero {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-block-end: 12px;
    }
    .hero-text,
    .names {
      display: grid;
      gap: 4px;
    }
    .names strong {
      font-size: 18px;
    }
    .meta {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .tab {
      padding-block-end: 16px;
      display: grid;
      gap: 16px;
    }
    .cards {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(8rem, 11rem) 1fr;
      gap: 8px 12px;
      margin: 0;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
  `,
})
export class StudentFile {
  private readonly api = inject(StudentsApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly notifications = inject(NotificationService);

  readonly id = input.required<string>();
  private readonly reload = signal(0);
  protected readonly tab = signal(0);
  protected readonly photoVersion = signal(0);
  protected readonly notFound = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Those that can be set by hand. Suspending has an action of its own, and so has lifting it: a suspended student only leaves here. */
  protected readonly statuses = computed(() =>
    STUDENT_STATUSES.filter(
      (st) =>
        st !== 'Suspended' &&
        (this.student()?.status !== 'Suspended' || !['Applicant', 'Active'].includes(st)),
    ),
  );
  protected readonly form = studentForm();
  protected readonly canManage = computed(() => this.auth.hasPermission(SP.studentsManage));
  protected readonly canChangeId = computed(() => this.auth.hasPermission(SP.idNumberChange));
  protected readonly canAskErasure = computed(() =>
    this.auth.hasPermissionAny([SP.erasureRequest, SP.erasureDecide]),
  );
  protected readonly canViewRelations = computed(() => this.auth.hasPermission(SP.relationsView));
  protected readonly canViewHistory = computed(() => this.auth.hasPermission(SP.auditView));
  /** Tabs other modules contribute, shown by permission. */
  private readonly contributedTabs = (inject(STUDENT_FILE_TABS, { optional: true }) ?? []).flat();
  protected readonly extraTabs = computed(() =>
    this.contributedTabs.filter((t) => this.auth.hasPermissionAny(t.anyOf)),
  );
  /** Header buttons other modules contribute, shown by permission and by the student's status. */
  private readonly contributedActions = (inject(STUDENT_ACTIONS, { optional: true }) ?? []).flat();
  protected readonly extraActions = computed(() => {
    const status = this.student()?.status;
    return this.contributedActions.filter(
      (a) => !!status && a.statuses.includes(status) && this.auth.hasPermissionAny(a.anyOf),
    );
  });
  /** The student as the links and marks of other modules get it. */
  private readonly contributedFor = computed(() => this.student());
  /** Header links other modules contribute, shown to whoever may open them for this student. */
  private readonly contributedLinks = (inject(STUDENT_LINKS, { optional: true }) ?? [])
    .flat()
    .map((link) => ({ link, visible: link.visible(this.contributedFor) }));
  protected readonly extraLinks = computed(() =>
    this.contributedLinks.filter(({ visible }) => visible()).map(({ link }) => link),
  );
  /** Marks other modules contribute, asked for by whoever may know them for this student. */
  private readonly contributedMarks = (inject(STUDENT_MARKS, { optional: true }) ?? [])
    .flat()
    .map((mark) => ({
      mark,
      visible: mark.visible(this.contributedFor),
      carriedBy: mark.carriedBy(),
    }));
  private readonly marksToAsk = computed(
    () => ({
      studentId: this.student()?.id,
      marks: this.contributedMarks.filter(({ visible }) => visible()),
    }),
    // Asks again only for another student or other marks, not each time the file or the user's roles are read again.
    {
      equal: (a, b) =>
        a.studentId === b.studentId &&
        a.marks.length === b.marks.length &&
        a.marks.every((m, i) => m === b.marks[i]),
    },
  );
  protected readonly extraMarks = toSignal(
    toObservable(this.marksToAsk).pipe(
      switchMap(({ studentId, marks }) =>
        studentId && marks.length
          ? combineLatest(
              marks.map(({ mark, carriedBy }) =>
                carriedBy(studentId).pipe(
                  // A mark that cannot be read is left out: the file shows without it.
                  catchError(() => of(false)),
                  startWith(false),
                  map((carried) => (carried ? [mark] : [])),
                ),
              ),
            ).pipe(map((carried) => carried.flat()))
          : of([]),
      ),
    ),
    { initialValue: [] as StudentMark[] },
  );
  private readonly loaded = computed(() => !!this.student());
  /** `?tab=<key>` opens a contributed tab (a notification's link). */
  private readonly openTab = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('tab'))),
    { initialValue: null },
  );
  private readonly nationalities = toSignal(
    nationalityList(this.api).pipe(catchError(() => of([]))),
    {
      initialValue: [],
    },
  );

  protected readonly student = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        this.api.student(id).pipe(
          map((s) => {
            this.notFound.set(false);
            this.reset(s);
            return s;
          }),
          catchError(() => {
            this.notFound.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  /** The newest first. Read again with the file: each change of it gives another student. */
  protected readonly suspensions = Loaded.following(() => {
    const student = this.student();
    return student && this.api.suspensions(student.id);
  });
  /** The one that stands, or none. Leaving the school does not end it. */
  protected readonly standing = computed(() =>
    (this.suspensions.value() ?? []).filter((s) => !s.endedAt),
  );

  private readonly guardians = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) => this.api.guardians(id).pipe(catchError(() => of([] as GuardianItem[])))),
    ),
    { initialValue: [] as GuardianItem[] },
  );
  protected readonly primary = computed(() => this.guardians().find((g) => g.isPrimary) ?? null);
  protected readonly emergency = computed(() =>
    this.guardians().filter((g) => g.isEmergencyContact),
  );

  private readonly enrolments = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        this.api.enrolments(id).pipe(catchError(() => of([] as EnrolmentItem[]))),
      ),
    ),
    { initialValue: [] as EnrolmentItem[] },
  );
  /** The running enrolment; between two years, the one that ended with the last year. They come newest first. */
  protected readonly current = computed(() => {
    const [newest] = this.enrolments();
    return (
      this.enrolments().find((e) => e.status === 'Enrolled') ??
      (newest?.status === 'Completed' ? newest : null)
    );
  });

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history('Student', this.id(), page, pageSize);
  private readonly nationalityNames = namesOfList(() => nationalityList(this.api), {
    leavesOutInactive: true,
  });
  protected readonly references: AuditReferences = {
    BranchId: namesOfBranches(),
    NationalityId: this.nationalityNames,
    BirthCountryId: this.nationalityNames,
  };

  constructor() {
    requireArabicName(this.form);
    effect(() => {
      const key = this.openTab();
      const index = this.extraTabs().findIndex((t) => t.key === key);
      if (key && index >= 0 && this.loaded()) {
        // Overview, personal, family, [relations], enrolment, grades, previous schools come first.
        untracked(() => this.tab.set((this.canViewRelations() ? 7 : 6) + index));
      }
    });
  }

  protected nationality(id: string | null) {
    return this.nationalities().find((x) => x.id === id) ?? null;
  }

  protected line(s: StudentDetails): string {
    return addressLine(s.address);
  }

  protected async openAction(action: StudentAction, s: StudentDetails): Promise<void> {
    const [component] = await Promise.all([
      action.load(),
      firstValueFrom(loadTexts(this.transloco, action.scope)),
    ]);
    const data: StudentActionTarget = {
      id: s.id,
      studentNumber: s.studentNumber,
      fullNameAr: s.fullNameAr,
      fullNameEn: s.fullNameEn,
    };
    this.dialog.open(component, {
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
      // A click outside must not lose what was typed.
      disableClose: true,
      data,
    });
  }

  protected refresh(): void {
    this.reload.update((n) => n + 1);
  }

  protected reset(s: StudentDetails): void {
    resetStudentForm(this.form, s);
    // The ID changes only with the code sent to the primary guardian (G3).
    this.form.controls.idType.disable({ emitEvent: false });
    this.form.controls.idNumber.disable({ emitEvent: false });
    if (!this.canManage()) this.form.disable({ emitEvent: false });
    this.form.markAsPristine();
    this.error.set(null);
  }

  protected save(s: StudentDetails): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.update(s, studentValue(this.form)).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success('students.saved');
        this.refresh();
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? 'validation.failed')
            : studentsErrorKey(e),
        );
      },
    });
  }

  protected setStatus(s: StudentDetails, status: StudentStatus): void {
    this.api.setStatus(s.id, status).subscribe({
      next: () => {
        this.notifications.success('students.saved');
        this.refresh();
      },
      error: (e: ApiError) => {
        const key = studentsErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }

  protected upload(s: StudentDetails, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.api.setPhoto(s.id, file).subscribe({
      next: () => {
        this.notifications.success('students.saved');
        this.photoVersion.update((n) => n + 1);
        this.refresh();
      },
      error: (e: ApiError) => {
        const key = studentsErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }

  protected changeId(s: StudentDetails): void {
    this.dialog
      .open<IdChangeDialog, StudentDetails, StudentDetails>(IdChangeDialog, {
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
        data: s,
      })
      .afterClosed()
      .subscribe((changed) => {
        if (!changed) return;
        this.notifications.success('students.idChange.done', { number: changed.studentNumber });
        this.refresh();
      });
  }
}
