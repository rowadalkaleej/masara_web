import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ComponentType } from '@angular/cdk/portal';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import {
  ApiError,
  BranchContextService,
  EffectiveSettingsService,
  LanguageService,
  NotificationService,
} from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { loadTimeOffAdder, timeOffKinds } from '@modules/education';
import {
  AppDatePipe,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  localName,
  todayIn,
} from '@shared';
import { ScheduleNextStep } from '../data-access/class-schedule-models';
import {
  WITHOUT_CLASS,
  coloursOf,
  gradeOf,
  known,
  leftOf,
  studentsOf,
  tabsOf,
  teachersOf,
} from '../data-access/class-schedule-view';
import { ClassScheduleStore, scheduleErrorKey } from '../data-access/class-schedule.store';
import { addDays, dayFrom } from '../data-access/days';
import { IepCountPipe } from '../ui/count-text';
import { monthInWords } from '../ui/day-text';
import { IepIsolatedPipe, IepPersonPipe, studentName } from '../ui/iep-ui';
import { ApproveScheduleDialog } from './approve-schedule-dialog';
import { NEXT_STEP_ID, NextStep, PlannedCount } from './next-step';
import { PlaceDialog } from './place-dialog';
import { PlacedSessionDialog, PlacedSessionResult } from './placed-session-dialog';
import { RemainingDaysDialog } from './remaining-days-dialog';
import { RescheduleDialog } from './reschedule-dialog';
import { ReschedulingCard } from './rescheduling-card';
import { ScheduleChangesDialog } from './schedule-changes-dialog';
import { ScheduleMonthView } from './schedule-month';
import { SCHEDULE_DIALOG, ScheduleStateTag, cellId, sessionId } from './schedule-ui';
import { TeacherDayDialog } from './teacher-day-dialog';
import { TeacherDay, TeacherWeek, teacherDayId } from './teacher-week';
import { FreeCell, WeekRegister } from './week-register';

/** What the address says. Whatever is null is left out of it. */
type Address = Partial<
  Record<'week' | 'view' | 'month' | 'by' | 'grade' | 'program' | 'teacher', string | null>
>;

const monthFrom = (text: string | undefined): string | null =>
  dayFrom(text && `${text}-01`)?.slice(0, 7) ?? null;

function addMonths(month: string, months: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + months, 1)).toISOString().slice(0, 7);
}

/**
 * The Class Schedule of the active branch: a week as a register of students by days or by teacher, or a month. The week, the view, the
 * tab and the filters are in the address. The register shows only what it takes to read a week, and everything else comes on a tap.
 */
@Component({
  selector: 'app-class-schedule-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    EmptyState,
    FormsModule,
    IepCountPipe,
    IepIsolatedPipe,
    IepPersonPipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatFormField,
    MatIcon,
    MatOption,
    MatSelect,
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    NextStep,
    PageHeader,
    PlannedCount,
    ReschedulingCard,
    RouterLink,
    ScheduleMonthView,
    ScheduleStateTag,
    TeacherWeek,
    TranslocoPipe,
    WeekRegister,
  ],
  providers: [ClassScheduleStore],
  template: `
    <app-page-header
      [title]="'iep.classSchedule.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('iep.classSchedule.noBranch' | transloco)"
    >
      <div actions>
        @if (canAddTimeOff()) {
          <button matButton="outlined" type="button" (click)="addTimeOff()">
            <mat-icon svgIcon="event_busy" aria-hidden="true" />
            {{ 'education.scheduling.addTimeOff' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (!branchId()) {
      <app-empty-state [title]="'iep.classSchedule.noBranch' | transloco" />
    } @else {
      <div class="period">
        <h2 #heading tabindex="-1" aria-live="polite">
          @if (isMonth()) {
            {{ monthInWords() }}
          } @else if (shown(); as w) {
            {{
              'iep.sessions.week.dates'
                | transloco
                  : {
                      start: (w.schedule.startDate | appDate | iepIsolated),
                      end: (w.schedule.endDate | appDate | iepIsolated),
                    }
            }}
          } @else {
            {{ 'iep.classSchedule.view.week' | transloco }}
          }
        </h2>
        @if (shown(); as w) {
          <app-schedule-state [state]="w.schedule.state" />
        }
        <div class="turn">
          <button matButton="outlined" type="button" (click)="turn(-1)">
            <mat-icon svgIcon="chevron_left" aria-hidden="true" />
            {{ turnKeys().previous | transloco }}
          </button>
          <button matButton="outlined" type="button" (click)="turnToNow()">
            {{ turnKeys().now | transloco }}
          </button>
          <button matButton="outlined" type="button" (click)="turn(1)">
            {{ turnKeys().next | transloco }}
            <mat-icon iconPositionEnd svgIcon="chevron_right" aria-hidden="true" />
          </button>
        </div>
        <mat-button-toggle-group
          hideSingleSelectionIndicator
          [value]="isMonth()"
          (change)="$event.value ? toMonth() : toWeek()"
          [attr.aria-label]="'iep.classSchedule.view.label' | transloco"
        >
          <mat-button-toggle [value]="false">{{
            'iep.classSchedule.view.week' | transloco
          }}</mat-button-toggle>
          <mat-button-toggle [value]="true">{{
            'iep.classSchedule.view.month' | transloco
          }}</mat-button-toggle>
        </mat-button-toggle-group>
      </div>
      @if (isMonth()) {
        <app-schedule-month [branchId]="branchId()!" [month]="shownMonth()" />
      } @else {
        <app-rescheduling-card
          [branchId]="branchId()!"
          [opensAt]="reschedule()"
          (opened)="decide($event)"
        />
        @if (store.notice(); as notice) {
          <div class="alert alert-warning" role="alert">{{ notice | transloco }}</div>
        }
        @if (store.failed()) {
          <app-load-failed (retry)="store.refresh()" />
        }
        <!-- Always there, so that a screen reader hears what comes into it. -->
        <div role="status">
          @if (store.planned(); as planned) {
            <app-planned-count class="line" [placed]="planned.placed" [left]="planned.notPlaced" />
          }
        </div>
        @if (shown(); as w) {
          @if (nextStep(); as step) {
            <app-schedule-next-step
              [step]="step"
              [left]="left()"
              [canApprove]="canApprove()"
              [saving]="planning()"
              (taken)="take($event)"
            />
          }
          @if (w.schedule.approvedBy) {
            <p class="line">
              {{
                'iep.classSchedule.approvedBy'
                  | transloco
                    : {
                        name: (w.schedule.approvedBy | iepPerson | iepIsolated),
                        at: (w.schedule.approvedAt | appDate: 'datetime' | iepIsolated),
                      }
              }}
              <button matButton type="button" (click)="showChanges()">
                {{ 'iep.classSchedule.changes.open' | transloco }}
              </button>
            </p>
          }
          @if (w.schedule.isOver) {
            <p class="line">{{ 'iep.classSchedule.isOver' | transloco }}</p>
          } @else if (store.isBranchInactive()) {
            <p class="line">{{ 'iep.classSchedule.branchInactive' | transloco }}</p>
          } @else if (w.schedule.schoolDayMinutes === null) {
            <p class="line">
              {{ 'iep.classSchedule.noLength' | transloco }}
              <a routerLink="/education/scheduling-settings">{{
                'iep.classSchedule.setLength' | transloco
              }}</a>
            </p>
          }
          <div class="toolbar">
            <mat-button-toggle-group
              hideSingleSelectionIndicator
              [value]="byTeacher()"
              (change)="go({ by: $event.value ? 'teacher' : null })"
              [attr.aria-label]="'iep.classSchedule.by.label' | transloco"
            >
              <mat-button-toggle [value]="false">{{
                'iep.classSchedule.by.students' | transloco
              }}</mat-button-toggle>
              <mat-button-toggle [value]="true">{{
                'iep.classSchedule.by.teachers' | transloco
              }}</mat-button-toggle>
            </mat-button-toggle-group>
            <div class="filter">
              <span class="filter-label" aria-hidden="true">{{
                'iep.classSchedule.filters.program' | transloco
              }}</span>
              <mat-form-field>
                <mat-select
                  canSelectNullableOptions
                  id="schedule-program"
                  [ngModel]="filters().programId"
                  (ngModelChange)="go({ program: $event })"
                  [aria-label]="'iep.classSchedule.filters.program' | transloco"
                >
                  <mat-option [value]="null">{{
                    'iep.classSchedule.filters.allPrograms' | transloco
                  }}</mat-option>
                  @for (p of w.programs; track p.id) {
                    <mat-option [value]="p.id">{{ p | localName }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            @if (byTeacher()) {
              <!-- In the register the tabs are this filter. -->
              <div class="filter">
                <span class="filter-label" aria-hidden="true">{{
                  'iep.classSchedule.filters.grade' | transloco
                }}</span>
                <mat-form-field>
                  <mat-select
                    canSelectNullableOptions
                    id="schedule-grade"
                    [ngModel]="filters().grade"
                    (ngModelChange)="go({ grade: $event })"
                    [aria-label]="'iep.classSchedule.filters.grade' | transloco"
                  >
                    <mat-option [value]="null">{{
                      'iep.classSchedule.filters.allGrades' | transloco
                    }}</mat-option>
                    @for (g of w.grades; track g.id) {
                      <mat-option [value]="g.id">{{ g | localName }}</mat-option>
                    }
                    @if (hasWithoutClass()) {
                      <mat-option [value]="withoutClass">{{
                        'iep.classSchedule.withoutClass' | transloco
                      }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
            }
            <div class="filter">
              <span class="filter-label" aria-hidden="true">{{
                'iep.classSchedule.filters.teacher' | transloco
              }}</span>
              <mat-form-field>
                <mat-select
                  canSelectNullableOptions
                  id="schedule-teacher"
                  [ngModel]="filters().teacherId"
                  (ngModelChange)="go({ teacher: $event })"
                  [aria-label]="'iep.classSchedule.filters.teacher' | transloco"
                >
                  <mat-option [value]="null">{{
                    'iep.classSchedule.filters.allTeachers' | transloco
                  }}</mat-option>
                  @for (t of w.teachers; track t.id) {
                    <mat-option [value]="t.id">{{ t | iepPerson }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
          </div>
          @if (!w.students.length) {
            <app-empty-state [title]="'iep.classSchedule.empty' | transloco" />
          } @else if (byTeacher()) {
            @if (teachers().length) {
              <app-teacher-week
                [days]="w.days"
                [teachers]="teachers()"
                [items]="w.items"
                [schoolDayMinutes]="w.schedule.schoolDayMinutes"
                (opened)="openTeacherDay($event)"
              />
            } @else {
              <app-empty-state [title]="'iep.classSchedule.noTeachers' | transloco" />
            }
          } @else if (tab(); as chosen) {
            <nav
              mat-tab-nav-bar
              class="tabs"
              animationDuration="0ms"
              mat-stretch-tabs="false"
              [tabPanel]="panel"
              [attr.aria-label]="'iep.classSchedule.grades' | transloco"
            >
              @for (t of tabs(); track t.id) {
                <a
                  mat-tab-link
                  class="tab"
                  [class.chosen]="t.id === chosen.id"
                  [active]="t.id === chosen.id"
                  [routerLink]="[]"
                  [queryParams]="t.link"
                  queryParamsHandling="merge"
                >
                  @if (t.grade) {
                    <bdi>{{ t.grade | localName }}</bdi>
                  } @else {
                    {{ 'iep.classSchedule.withoutClass' | transloco }}
                  }
                  @if (t.left) {
                    &ngsp;<span class="count" aria-hidden="true">{{ t.left }}</span>
                    <span class="cdk-visually-hidden">{{
                      t.left | iepCount: 'iep.classSchedule.left'
                    }}</span>
                  }
                </a>
              }
            </nav>
            <mat-tab-nav-panel #panel>
              <app-week-register
                [days]="w.days"
                [students]="students()"
                [items]="w.items"
                [allStudents]="w.students"
                [colours]="colours()"
                [canPlan]="store.canPlan()"
                (opened)="openSession($event)"
                (placed)="openCell($event)"
              />
            </mat-tab-nav-panel>
          } @else {
            <app-empty-state [title]="'iep.classSchedule.emptyFiltered' | transloco" />
          }
        } @else if (!store.failed()) {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      }
    }
  `,
  styles: `
    .period {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin-block-end: 16px;
    }
    h2 {
      margin: 0;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
    }
    .turn {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-inline-start: auto;
    }
    .turn mat-icon:dir(rtl) {
      transform: scaleX(-1);
    }
    .line {
      display: block;
      margin: 0 0 8px;
      color: var(--color-text-secondary);
    }
    mat-button-toggle-group {
      --mat-button-toggle-height: 38px;
      --mat-button-toggle-shape: 6px;
      --mat-button-toggle-selected-state-background-color: var(--color-primary);
      --mat-button-toggle-selected-state-text-color: #fff;
      background: var(--color-surface);
    }
    .tabs {
      --mat-tab-container-height: 46px;
      --mat-tab-active-label-text-color: #fff;
      --mat-tab-active-focus-label-text-color: #fff;
      --mat-tab-active-hover-label-text-color: #fff;
      margin-block-end: 8px;
    }
    .tab.chosen {
      background: var(--color-primary);
    }
    .count {
      margin-inline-start: 8px;
      padding-inline: 8px;
      border: 1px solid currentcolor;
      border-radius: 4px;
      font-size: 12px;
      line-height: 18px;
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 760px) {
      .turn {
        margin-inline-start: 0;
      }
    }
  `,
})
export class ClassSchedulePage {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(ClassScheduleStore);

  /** `?week=`: any day of it. Without one it is that of today. */
  readonly week = input<string>();
  /** `?view=month` */
  readonly view = input<string>();
  /** `?month=2030-01` */
  readonly month = input<string>();
  /** `?by=teacher` */
  readonly by = input<string>();
  /** `?grade=`: its id, or `none`. It is the tab of the register, and a filter in the week by teacher. */
  readonly grade = input<string>();
  readonly program = input<string>();
  readonly teacher = input<string>();
  /** `?reschedule=`: something led to the sessions that need rescheduling. The id of one of them, or `true` for the first. */
  readonly reschedule = input<string>();

  private readonly rescheduling = viewChild(ReschedulingCard);

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private opened?: MatDialogRef<unknown>;
  private isAddingTimeOff = false;
  private isGone = false;

  protected readonly branch = this.context.activeBranch;
  protected readonly branchId = this.context.activeBranchId;
  protected readonly shown = this.store.week;
  protected readonly isMonth = computed(() => this.view() === 'month');
  protected readonly byTeacher = computed(() => this.by() === 'teacher');
  private readonly askedDay = computed(() => dayFrom(this.week()));
  protected readonly shownMonth = computed(
    () =>
      monthFrom(this.month()) ?? (this.askedDay() ?? todayIn(this.settings.timeZone())).slice(0, 7),
  );
  private readonly inWords = monthInWords();
  protected readonly monthInWords = computed(() => this.inWords(this.shownMonth()));
  protected readonly turnKeys = computed(() => {
    const of = this.isMonth() ? 'iep.classSchedule.month' : 'iep.sessions.week';
    return { previous: `${of}.previous`, now: `${of}.now`, next: `${of}.next` };
  });

  protected readonly withoutClass = WITHOUT_CLASS;
  protected readonly hasWithoutClass = computed(
    () => !!this.shown()?.students.some((s) => gradeOf(s) === WITHOUT_CLASS),
  );
  protected readonly filters = computed(() => {
    const { programs = [], grades = [], teachers = [] } = this.shown() ?? {};
    const isWithoutClass = this.grade() === WITHOUT_CLASS && this.hasWithoutClass();
    return {
      programId: known(this.program(), programs),
      grade: isWithoutClass ? WITHOUT_CLASS : known(this.grade(), grades),
      teacherId: known(this.teacher(), teachers),
    };
  });
  /** Of every Grade, because each tab has its number. */
  private readonly filtered = computed(() => {
    const week = this.shown();
    return week ? studentsOf(week, { ...this.filters(), grade: null }) : [];
  });
  protected readonly tabs = computed(() => {
    const week = this.shown();
    return (week ? tabsOf(week, this.filtered()) : []).map((t) => ({
      ...t,
      link: { grade: t.id },
    }));
  });
  /** The first one, when the address names none or one that is not there. */
  protected readonly tab = computed(
    () => this.tabs().find((t) => t.id === this.grade()) ?? this.tabs()[0],
  );
  /** Only those of one tab are drawn. */
  protected readonly students = computed(() =>
    this.filtered().filter((s) => gradeOf(s) === this.tab()?.id),
  );
  protected readonly teachers = computed(() => {
    const week = this.shown();
    return week ? teachersOf(week, this.filters()) : [];
  });
  protected readonly colours = computed(() => {
    const week = this.shown();
    return week ? coloursOf(week) : new Map<string, string>();
  });
  private readonly timeOffKinds = timeOffKinds();
  /** Not in the month, which does not show what needs rescheduling afterwards. The dialog asks for a day of its own, so a week that is over
   * has the button. */
  protected readonly canAddTimeOff = computed(
    () =>
      !!this.branchId() &&
      !this.isMonth() &&
      !this.store.isBranchInactive() &&
      this.timeOffKinds().length > 0,
  );
  /** The week is being copied or filled. */
  protected readonly planning = signal(false);
  protected readonly nextStep = computed(() =>
    this.store.canPlan() ? (this.shown()?.schedule.nextStep ?? null) : null,
  );
  /** Of the whole week, whatever the filters show. */
  protected readonly left = computed(() => leftOf(this.shown()?.students ?? []));
  protected readonly canApprove = computed(
    () => this.store.canPlan() && this.shown()?.schedule.state !== 'Approved',
  );

  constructor() {
    effect(() => {
      const [branchId, day, isMonth] = [this.branchId(), this.askedDay(), this.isMonth()];
      untracked(() => this.store.open(isMonth ? null : branchId, day));
    });
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
      this.opened?.close();
    });
  }

  protected go(address: Address): void {
    void this.router.navigate([], { queryParams: address, queryParamsHandling: 'merge' });
  }

  protected turn(by: 1 | -1): void {
    if (this.isMonth()) {
      this.go({ month: addMonths(this.shownMonth(), by) });
      return;
    }
    // By the address, so that a second tap counts before the first week is there.
    const from =
      this.askedDay() ?? this.shown()?.schedule.startDate ?? todayIn(this.settings.timeZone());
    this.go({ week: addDays(from, 7 * by) });
  }

  protected turnToNow(): void {
    this.go(
      this.isMonth() ? { month: todayIn(this.settings.timeZone()).slice(0, 7) } : { week: null },
    );
  }

  protected toMonth(): void {
    const day = this.shown()?.schedule.startDate ?? this.askedDay();
    this.go({ view: 'month', month: day?.slice(0, 7) ?? null });
  }

  protected toWeek(): void {
    this.go({ view: null, month: null });
  }

  protected openCell(cell: FreeCell): void {
    this.open<string>(PlaceDialog, cell, (placed) =>
      this.focus(placed ? sessionId(placed) : cellId(cell.studentId, cell.day)),
    );
  }

  protected openSession(id: string): void {
    this.open<PlacedSessionResult>(PlacedSessionDialog, id, (result) => {
      if (!result?.isRemoved) {
        this.focus(sessionId(id));
        return;
      }
      const { service, studentId, day } = result.item;
      const student = this.shown()?.students.find((s) => s.id === studentId);
      const lang = this.language.code();
      void this.announcer.announce(
        this.transloco.translate('iep.classSchedule.session.removed', {
          service: localName(lang, service.nameAr, service.nameEn),
          student: student ? studentName(student, lang) : '',
        }),
      );
      this.focus(cellId(studentId, day));
    });
  }

  protected openTeacherDay(day: TeacherDay): void {
    this.open(TeacherDayDialog, day, () => this.focus(teacherDayId(day)));
  }

  protected take(step: ScheduleNextStep): void {
    if (step === 'Approve') this.approve();
    else if (step === 'ChooseDays') this.chooseDays();
    else this.plan(step === 'Fill' ? 'fill' : 'copy');
  }

  private chooseDays(): void {
    this.open(RemainingDaysDialog, null, () => this.focus(NEXT_STEP_ID));
  }

  /** @param sessionId The session to begin with; null for the first one. */
  protected decide(sessionId: string | null): void {
    this.open(RescheduleDialog, sessionId, () => {
      // What was decided can be in the week that is shown.
      this.readAgain();
      this.focus(null);
    });
  }

  protected async addTimeOff(): Promise<void> {
    // Its code takes a moment the first time, and a second tap would open it twice.
    if (this.isAddingTimeOff) return;
    this.isAddingTimeOff = true;
    const branchId = this.branchId()!;
    const kinds = this.timeOffKinds();
    this.store.notice.set(null);
    try {
      const adder = this.injector.get(await loadTimeOffAdder());
      if (this.isGone || this.branchId() !== branchId) return;
      const added = await adder.add(branchId, kinds);
      if (added && !this.isGone) this.readAgain();
    } catch {
      this.notifications.error('errors.unavailable');
    } finally {
      this.isAddingTimeOff = false;
    }
  }

  /** The week that is shown, and what needs rescheduling. */
  private readAgain(): void {
    this.rescheduling()?.reload();
    this.store.refresh();
  }

  private plan(by: 'copy' | 'fill'): void {
    if (this.planning()) return;
    this.planning.set(true);
    const shown = () => `${this.branchId()} ${this.shown()?.schedule.startDate}`;
    const asked = shown();
    this.store.plan(by).subscribe({
      next: () => this.planning.set(false),
      error: (e: ApiError) => {
        this.planning.set(false);
        // The person can have turned to another week, which this says nothing about.
        if (this.isGone || shown() !== asked) return;
        this.store.refresh(scheduleErrorKey(e));
      },
    });
  }

  private approve(): void {
    this.open<string>(ApproveScheduleDialog, null, (problem) => {
      if (problem) this.openSession(problem);
      else this.focus(null);
    });
  }

  protected showChanges(): void {
    this.open(ScheduleChangesDialog, this.shown()!.schedule.startDate, () => this.focus(null));
  }

  private open<R>(
    dialog: ComponentType<unknown>,
    data: unknown,
    closed: (result: R | undefined) => void,
  ): void {
    this.store.notice.set(null);
    const opened = this.dialog.open<unknown, unknown, R>(dialog, {
      ...SCHEDULE_DIALOG,
      injector: this.injector,
      data,
    });
    this.opened = opened;
    opened.afterClosed().subscribe((result) => {
      this.opened = undefined;
      // A link in the dialog can have led to another page.
      if (!this.isGone) closed(result);
    });
  }

  /** On this place of the week, or on its title when that is not there any more. */
  private focus(id: string | null): void {
    afterNextRender(
      () => {
        const place = id && this.host.nativeElement.querySelector<HTMLElement>(`[id="${id}"]`);
        (place || this.heading()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }
}
