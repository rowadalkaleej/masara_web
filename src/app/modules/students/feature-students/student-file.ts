import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Signal,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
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
  HasUnsavedChanges,
  HijriPipe,
  LoadFailed,
  Loaded,
  LoadedView,
  LocalNamePipe,
  PageHeader,
  Tag,
  namesOfBranches,
  namesByIds,
  Skeleton,
} from '@shared';
import {
  Observable,
  catchError,
  combineLatest,
  firstValueFrom,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { Answer, answered, ifAllowed } from '../data-access/answer';
import {
  FamilyName,
  EnrolmentItem,
  STUDENT_STATUSES,
  StudentDetails,
  StudentStatus,
} from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { ExtensionOutlet } from '../ui/extension-outlet';
import { IdChangeDialog } from '../ui/id-change-dialog';
import { StatusTag } from '../ui/status-tag';
import { ErasureDialogs } from '../ui/erasure-dialogs';
import { BarAction, FileAction, RunningAction } from '../ui/file-action';
import { erasureOnFile } from '../ui/student-erasure';
import { Suspensions, suspensionActions } from '../ui/student-suspension';
import { StudentPermissions } from '../ui/student-permissions';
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
import { FilePersonal } from './file-personal';
import { STUDENTS_ABOVE } from '../ui/pages-above';

/** How many buttons the title bar has at most beside "More": on a phone there is room for one. */
const IN_BAR = { phone: 1, desktop: 3 };
/** Where a row of a list becomes a card too. */
const PHONE = '(max-width: 639.98px)';

/**
 * The student file (frontend.md): a header with photo, names, number, status, branch and current group, and tabs
 * Overview, Personal (`FilePersonal`), Family, Relations (managers), Enrolment, Subjects and grades, Previous schools and History.
 */
@Component({
  selector: 'app-student-file',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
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
    Suspensions,
    Tag,
    StudentPhoto,
    FilePersonal,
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
  providers: [
    ErasureDialogs,
    { provide: StudentPermissions, useFactory: () => inject(StudentFile).permissions },
  ],
  template: `
    @if (notFound()) {
      <div class="card">
        <p>{{ 'students.file.notFound' | transloco }}</p>
        <a routerLink="/students">{{ 'students.list.title' | transloco }}</a>
      </div>
    }
    @if (file.failed()) {
      <app-load-failed (retry)="file.reload()" />
    }
    @if (student(); as s) {
      <app-page-header [title]="s | studentName" [subtitle]="s.studentNumber" [above]="above">
        <div actions class="actions">
          @for (a of inBar(); track a.key) {
            @if (a.run) {
              <button matButton="outlined" type="button" (click)="a.run()">
                <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
              </button>
            } @else {
              <a matButton="outlined" [routerLink]="a.link" [queryParams]="a.queryParams">
                <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
              </a>
            }
          }
          @if (inMenu().length) {
            <button
              #more="matMenuTrigger"
              matButton="outlined"
              type="button"
              [matMenuTriggerFor]="moreMenu"
            >
              {{ 'common.more' | transloco }}
              <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
            </button>
            <input
              #photo
              type="file"
              hidden
              accept="image/png,image/jpeg,image/webp"
              (change)="upload(s, $event)"
            />
            <mat-menu #moreMenu="matMenu" xPosition="before">
              @for (a of inMenu(); track a.key) {
                @if (a.run) {
                  <button mat-menu-item type="button" (click)="choose(a)">
                    <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
                  </button>
                } @else if (a.submenu) {
                  <button mat-menu-item type="button" [matMenuTriggerFor]="statusMenu">
                    <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
                  </button>
                } @else {
                  <a mat-menu-item [routerLink]="a.link" [queryParams]="a.queryParams">
                    <mat-icon [svgIcon]="a.icon" /> {{ a.labelKey | transloco }}
                  </a>
                }
              }
            </mat-menu>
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
          @if (onHold(); as reason) {
            <app-tag tone="information">{{
              'students.erasure.hold.stands'
                | transloco: { reason: 'students.erasure.hold.reasons.' + reason | transloco }
            }}</app-tag>
          }
          @if (current(); as e) {
            <span
              >{{ e.branchName }} · {{ e | localPair: 'grade' }} ·
              {{ e | localPair: 'group' }}</span
            >
          }
        </div>
      </section>
      @if (permissions.failed()) {
        <app-load-failed (retry)="permissions.reload()" />
      }
      @if (suspensions.failed()) {
        <app-load-failed (retry)="suspensions.reload()" />
      }
      @if (standing().length) {
        <app-suspensions [suspensions]="standing()" [isNotice]="true" />
      }

      <mat-tab-group [selectedIndex]="tabIndex()" (selectedIndexChange)="tab.set(tabs()[$event])">
        <mat-tab [label]="'students.tabs.overview' | transloco">
          <div class="tab has-gap">
            <div class="cards has-gap">
              @if (guardians.failed()) {
                <app-load-failed (retry)="guardians.reload()" />
              } @else if (!guardians.value()) {
                <app-skeleton kind="list" />
              } @else {
                <section class="card">
                  <h2 class="card-title">{{ 'students.overview.legalGuardian' | transloco }}</h2>
                  @if (primary(); as g) {
                    <app-guardian-card [g]="g" [isSuspended]="isSuspended()" />
                  } @else {
                    <p class="muted">{{ 'students.guardians.none' | transloco }}</p>
                  }
                </section>
                <section class="card">
                  <h2 class="card-title">{{ 'students.overview.emergency' | transloco }}</h2>
                  @for (g of emergency(); track g.userId) {
                    <app-guardian-card [g]="g" [isSuspended]="isSuspended()" />
                  } @empty {
                    <p class="muted">—</p>
                  }
                </section>
              }
              <section class="card">
                <h2 class="card-title">{{ 'students.overview.basics' | transloco }}</h2>
                <dl class="fields">
                  <dt>{{ 'students.fields.dateOfBirth' | transloco }}</dt>
                  <dd>{{ s.dateOfBirth | appDate }} · {{ s.dateOfBirth | hijri }}</dd>
                  <dt>{{ 'students.fields.nationality' | transloco }}</dt>
                  <dd>
                    @if (!s.nationalityId) {
                      —
                    } @else if (nationality.failed()) {
                      {{ 'audit.nameUnavailable' | transloco }}
                    } @else if (nationality.value(); as found) {
                      {{ (found[0] | localName) || ('audit.gone' | transloco) }}
                    }
                  </dd>
                  <dt>{{ 'students.fields.idNumber' | transloco }}</dt>
                  <dd>
                    <bdi dir="ltr">{{ s.idNumber }}</bdi>
                  </dd>
                  <dt>{{ 'students.sections.address' | transloco }}</dt>
                  <dd>{{ line(s) }}</dd>
                </dl>
              </section>
            </div>
          </div>
        </mat-tab>
        <mat-tab [label]="'students.tabs.personal' | transloco" bodyClass="sticks-to-page">
          <div class="tab has-gap">
            <app-file-personal [student]="s" (changed)="refresh()" />
          </div>
        </mat-tab>
        <mat-tab [label]="'students.tabs.family' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap">
              <app-file-family
                [student]="s"
                [relations]="relations"
                [isSuspended]="isSuspended()"
                (changed)="refresh()"
              />
            </div>
          </ng-template>
        </mat-tab>
        @if (hasRelations()) {
          <mat-tab [label]="'students.tabs.relations' | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap">
                <app-file-relations
                  [student]="s"
                  [relations]="relations"
                  [isSuspended]="isSuspended()"
                />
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
        @if (hasGrades()) {
          <mat-tab [label]="'students.tabs.grades' | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap"><app-file-grades [results]="grades" /></div>
            </ng-template>
          </mat-tab>
        }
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
        @if (hasHistory()) {
          <mat-tab [label]="'students.tabs.history' | transloco">
            <ng-template matTabContent>
              <div class="tab has-gap">
                <app-suspensions [suspensions]="suspensions.value() ?? []" />
                @if (hasLog()) {
                  <app-audit-table [load]="history" [references]="references" />
                }
              </div>
            </ng-template>
          </mat-tab>
        }
      </mat-tab-group>
    } @else if (!notFound() && !file.failed()) {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .hero {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-block-end: 12px;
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
export class StudentFile implements HasUnsavedChanges {
  private readonly personal = viewChild(FilePersonal);
  private readonly more = viewChild<MatMenuTrigger>('more');
  private readonly photo = viewChild<ElementRef<HTMLInputElement>>('photo');
  private readonly api = inject(StudentsApi);
  /** Its parts get it by injection. */
  readonly permissions = new StudentPermissions(computed(() => this.student()?.branchId ?? null));
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly notifications = inject(NotificationService);

  readonly id = input.required<string>();
  protected readonly above = [STUDENTS_ABOVE];
  private readonly reload = signal(0);
  protected readonly photoVersion = signal(0);
  /** Those that can be set by hand. Suspending has an action of its own, and so has lifting it: a suspended student only leaves here. */
  protected readonly statuses = computed(() =>
    STUDENT_STATUSES.filter(
      (st) =>
        st !== 'Suspended' &&
        (this.student()?.status !== 'Suspended' || !['Applicant', 'Active'].includes(st)),
    ),
  );
  private readonly canManage = computed(() => this.permissions.has(SP.studentsManage));
  private readonly canChangeId = computed(() => this.permissions.has(SP.idNumberChange));
  private readonly canViewHistory = computed(() => this.permissions.has(SP.auditView));
  /** Tabs other modules contribute, shown by permission. */
  private readonly contributedTabs = (inject(STUDENT_FILE_TABS, { optional: true }) ?? []).flat();
  protected readonly extraTabs = computed(() =>
    this.contributedTabs.filter((t) => this.permissions.hasAny(t.anyOf)),
  );
  /** Actions other modules contribute, shown by permission and by the student's status. */
  private readonly contributedActions = (inject(STUDENT_ACTIONS, { optional: true }) ?? []).flat();
  private readonly extraActions = computed(() => {
    const status = this.student()?.status;
    return this.contributedActions.filter(
      (a) => !!status && a.statuses.includes(status) && this.permissions.hasAny(a.anyOf),
    );
  });
  /** The student as the links and marks of other modules get it. */
  private readonly contributedFor = computed(() => this.student());
  /** Links other modules contribute, shown to whoever may open them for this student. */
  private readonly contributedLinks = (inject(STUDENT_LINKS, { optional: true }) ?? [])
    .flat()
    .map((link) => ({ link, visible: link.visible(this.contributedFor) }));
  private readonly extraLinks = computed(() =>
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
  /** `?tab=<key>` opens a contributed tab (a notification's link). */
  private readonly openTab = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('tab'))),
    { initialValue: null },
  );
  /** After a failure the student that was read last stays, with a form that is open. */
  protected readonly file = Loaded.following(
    () => {
      this.reload();
      return answered(this.api.student(this.id()), 404);
    },
    this.id,
    true,
  );
  protected readonly student = computed(() => this.file.value()?.given ?? null);
  protected readonly notFound = computed(() => this.file.value()?.given === null);

  private readonly nationalityId = computed(() => this.student()?.nationalityId ?? null);
  /** By its id, as the history has it: the list to choose from leaves out one that is no longer active. */
  protected readonly nationality = Loaded.following(() => {
    const id = this.nationalityId();
    return id ? this.api.listNames([id]) : null;
  });

  /** The newest first. Read again with the file: each change of it gives another student. */
  protected readonly suspensions = Loaded.following(
    () => {
      const student = this.student();
      return student && this.api.suspensions(student.id);
    },
    () => this.student()?.id,
  );
  /** The one that stands, or none. Leaving the school does not end it. */
  protected readonly standing = computed(() =>
    (this.suspensions.value() ?? []).filter((s) => !s.endedAt),
  );

  /** Whether this person may read these is for the API to say, by their roles in the branch of the student. */
  private readonly results = this.ifGiven((id) => this.api.results(id));
  protected readonly grades = this.results.map(({ given }) => given);
  protected readonly hasGrades = this.tabOf(this.results);
  protected readonly relations = this.ifGiven((id) => this.api.relations(id));
  protected readonly hasRelations = this.tabOf(this.relations);
  /** The least that tells whether the API gives the log: to who may read it in the whole organization, whatever they hold in a branch. */
  private readonly log = this.ifGiven((_, student) =>
    this.canViewHistory() ? this.api.history(student, 1, 1) : null,
  );
  protected readonly hasLog = this.tabOf(this.log);
  protected readonly hasHistory = computed(
    () => this.canViewHistory() && (this.hasLog() || !!this.suspensions.value()?.length),
  );

  /** The tabs in their order. A tab can come later, so the one that is open is known by its key. */
  protected readonly tabs = computed(() => [
    ...['overview', 'personal', 'family'],
    ...(this.hasRelations() ? ['relations'] : []),
    'enrolment',
    ...(this.hasGrades() ? ['grades'] : []),
    'previousSchools',
    ...this.extraTabs().map(({ key }) => contributedTab(key)),
    ...(this.hasHistory() ? ['history'] : []),
  ]);
  protected readonly tab = signal('overview');
  protected readonly tabIndex = computed(() => Math.max(0, this.tabs().indexOf(this.tab())));

  /** Null until the suspensions were read: then nobody knows who can sign in. */
  protected readonly isSuspended = computed(() =>
    this.suspensions.value() ? this.standing().length > 0 : null,
  );

  /** What leads on from the file, before what is done with it: no menu entry leads to these pages of the student. */
  private readonly fromModules = computed<BarAction[]>(() => {
    const s = this.student();
    if (!s) return [];
    return [
      ...this.extraLinks().map(({ key, labelKey, icon, route, queryParams }) => ({
        key,
        labelKey,
        icon,
        link: route(s.id),
        queryParams: queryParams?.(s.id),
      })),
      ...this.extraActions().map((action) => ({
        key: action.key,
        labelKey: action.labelKey,
        icon: action.icon,
        run: () => void this.openAction(action, s),
      })),
    ];
  });
  private readonly suspending = suspensionActions({
    permissions: this.permissions,
    student: this.student,
    stands: computed(() => this.standing().length > 0),
    changed: () => this.refresh(),
  });
  private readonly erasure = erasureOnFile(this.student, this.permissions);
  protected readonly onHold = this.erasure.onHold;
  private readonly room = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE)
      .pipe(map(({ matches }) => (matches ? IN_BAR.phone : IN_BAR.desktop))),
    { initialValue: IN_BAR.desktop },
  );
  /** The rest is in the menu "More", so that the title bar stays on one row. */
  protected readonly inBar = computed(() => this.fromModules().slice(0, this.room()));
  protected readonly inMenu = computed<FileAction[]>(() => {
    const s = this.student();
    if (!s) return [];
    const manage: FileAction[] = [
      { key: 'status', labelKey: 'students.file.status', icon: 'flag', submenu: 'statuses' },
      {
        key: 'photo',
        labelKey: 'students.file.photo',
        icon: 'photo_camera',
        run: () => this.photo()?.nativeElement.click(),
      },
    ];
    const changeId: FileAction = {
      key: 'id',
      labelKey: 'students.idChange.title',
      icon: 'badge',
      run: () => this.changeId(s),
    };
    return [
      ...this.fromModules().slice(this.room()),
      ...(this.canManage() ? manage : []),
      ...this.suspending(),
      ...(this.canChangeId() ? [changeId] : []),
      ...this.erasure.actions(),
    ];
  });

  protected readonly guardians = Loaded.following(() => {
    this.reload();
    return this.api.guardians(this.id());
  }, this.id);
  protected readonly primary = computed(
    () => this.guardians.value()?.find((g) => g.isPrimary) ?? null,
  );
  protected readonly emergency = computed(() =>
    (this.guardians.value() ?? []).filter((g) => g.isEmergencyContact),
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
    this.api.history(this.student()!, page, pageSize);
  private readonly nationalityNames = namesByIds((ids) => this.api.listNames(ids));
  protected readonly references: AuditReferences = {
    BranchId: namesOfBranches(),
    NationalityId: this.nationalityNames,
    BirthCountryId: this.nationalityNames,
    FamilyId: namesByIds(
      (ids) => this.api.familyNames(ids).pipe(map((families) => families.map(withCardNumber))),
      { leavesOutHidden: true },
    ),
  };

  constructor() {
    effect(() => {
      const key = this.openTab();
      if (key) this.tab.set(contributedTab(key));
    });
  }

  /** A part of the file, read again with it: each change of it gives another student. `read` gives null for a part that is not asked for. */
  private ifGiven<T>(
    read: (studentId: string, student: StudentDetails) => Observable<T> | null,
  ): Loaded<Answer<T>> {
    return Loaded.following(
      () => {
        const student = this.student();
        const part = student && read(student.id, student);
        return part && ifAllowed(part);
      },
      () => this.student()?.id,
    );
  }

  /** Whether its tab is there: once it is known that it was given. While it is read again after a failure, the tab stays. */
  private tabOf(part: LoadedView<Answer<unknown>>): Signal<boolean> {
    return linkedSignal<TabState, boolean>({
      source: () => ({
        studentId: this.student()?.id,
        answer: part.value(),
        failed: part.failed(),
      }),
      computation: ({ studentId, answer, failed }, before) =>
        answer
          ? answer.given !== null
          : failed || (before?.source.studentId === studentId && before?.value === true),
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.personal()?.hasUnsavedChanges();
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected line(s: StudentDetails): string {
    return addressLine(s.address);
  }

  /** From the menu. It closes first and gives the focus back to its button, where it returns to after a dialog. */
  protected choose(action: RunningAction): void {
    this.more()?.closeMenu();
    action.run();
  }

  private async openAction(action: StudentAction, s: StudentDetails): Promise<void> {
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

  private changeId(s: StudentDetails): void {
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

interface TabState {
  studentId: string | undefined;
  answer: Answer<unknown> | null;
  failed: boolean;
}

/** Another module may choose a key that a tab of the file has too. */
const contributedTab = (key: string) => `other.${key}`;

/** Two families can have the same name, so the card number stands after it. */
function withCardNumber({ id, nameAr, nameEn, familyCardNumber }: FamilyName) {
  const name = (text: string) => [text, familyCardNumber].filter(Boolean).join(' · ');
  return { id, nameAr: name(nameAr), nameEn: name(nameEn || nameAr) };
}
