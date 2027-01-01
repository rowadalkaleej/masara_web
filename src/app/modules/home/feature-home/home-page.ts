import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  CARE_TEAM_ROLES,
  LanguageService,
  NavBadgesService,
} from '@core';
import {
  CountTextPipe,
  LoadFailed,
  PageHeader,
  Skeleton,
  countText,
  isolated,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { Subject, switchMap } from 'rxjs';
import {
  HEAD_SUPERVISOR,
  HomeApi,
  SUPERVISOR_ROLES,
  readsOverview,
  supervisedBranch,
} from '../data-access/home.api';
import { HomeData, HomePart } from '../data-access/models';
import { HomeLayout, homeLayout } from '../data-access/layout';
import { badgeCounts, hasSpecialEducation, shownBranches } from '../data-access/view';
import { Bilingual, HomeTask, buildTasks, isoDay, tasksFailed } from '../data-access/tasks';
import { CareTeamStudentsCard } from './care-team-students';
import { ClassAccommodationsLine } from './class-accommodations-line';
import { HeadSupervisor } from './head-supervisor';
import { HomeDashboard } from './home-dashboard';
import { HomeLine } from './home-line';
import { HomeQueue } from './home-queue';
import { OtherBranches } from './other-branches';
import { OverviewOutlet, OverviewRead } from './overview-outlet';
import { TodayOutlet } from './today-outlet';

const ACADEMIC_COORDINATOR = ['academic_coordinator'];

export { homeLayout };
export type { HomeLayout };

/**
 * The signed-in user's home (role dashboards W0–W5): a greeting in the title bar, then the layout for their roles,
 * filled with only what those roles reach. Also feeds the menu's counts.
 */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CountTextPipe,
    LoadFailed,
    PageHeader,
    TranslocoPipe,
    CareTeamStudentsCard,
    ClassAccommodationsLine,
    HeadSupervisor,
    HomeDashboard,
    HomeLine,
    HomeQueue,
    OtherBranches,
    OverviewOutlet,
    TodayOutlet,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    @if (!isFilled()) {
      <app-page-header [title]="greeting()" [subtitle]="subtitle()" />
    }
    @if (canHoldSessions()) {
      <app-today-outlet
        [hasList]="!isSupervisor()"
        (filled)="fill($event)"
        (left)="sessionsLeft.set($event)"
        (changed)="load()"
      />
    }
    @if (isFilled()) {
      <!-- The session that runs is all there is. -->
    } @else {
      @if (data(); as d) {
        @if (isSupervisor() && sessionsLeft()) {
          <app-home-line
            link="/iep/today"
            icon="today"
            [text]="sessionsLeft() | countText: 'home.sessionsLeft'"
          />
        }
        @if (d.failed.includes('waitingConversations')) {
          <app-load-failed class="block" textKey="home.failed.conversations" (retry)="load()" />
        } @else if (d.waitingConversations) {
          <app-home-line
            class="conversations"
            link="/conversations/inbox"
            [queryParams]="{ inBranch: supervised()!.id }"
            icon="inbox"
            [text]="d.waitingConversations | countText: 'home.conversationsWaiting'"
          >
            @if (isHead()) {
              <bdi class="branch">{{ nameOf(supervised()!.id) }}</bdi>
            }
          </app-home-line>
        }
        @for (part of lineParts(); track part.name) {
          @if (d.failed.includes(part.name)) {
            <app-load-failed class="block" [textKey]="part.textKey" (retry)="load()" />
          }
        }
        @if (d.classAccommodations.length) {
          <app-class-accommodations-line [students]="d.classAccommodations" />
        }
        @if (d.sessionStudents) {
          <app-home-line
            class="my-sessions"
            link="/iep/sessions"
            icon="event_note"
            [text]="d.sessionStudents | countText: 'home.mySessions'"
          />
        }
        @for (b of d.education?.withoutSpecialization; track b.branchId) {
          <app-home-line
            class="without-specialization"
            link="/education/staff-without-specialization"
            [queryParams]="{ inBranch: b.branchId }"
            icon="psychology"
            [text]="b.count | countText: 'home.withoutSpecialization'"
          >
            @if (context.branches().length > 1) {
              <bdi class="branch">{{ nameOf(b.branchId) }}</bdi>
            }
          </app-home-line>
        }
      }
      <!-- The overview does not wait for the rest of the page. -->
      @if (overviewOf(); as branchId) {
        <app-overview-outlet
          [branchId]="branchId"
          (opened)="overview.set($event)"
          (changed)="load()"
        />
      }
      @if (data(); as d) {
        @if (isHead()) {
          <app-head-supervisor
            [branches]="d.overviewBranches"
            [failed]="d.failed.includes('overviewBranches')"
            (retry)="load()"
          />
        } @else if (d.failed.includes('overviewBranches')) {
          <app-load-failed class="block" textKey="home.failed.branches" (retry)="load()" />
        }
        @if (otherBranches().length) {
          <app-other-branches class="block" [branches]="otherBranches()" />
        }
        @for (b of readBranches(); track b.branchId) {
          <app-home-line
            class="special-education"
            [link]="'/iep/overview/' + b.branchId"
            icon="diversity_3"
            [text]="
              'home.specialEducation.sentence'
                | transloco
                  : {
                      students: (b.students | countText: 'home.specialEducation.students'),
                      waiting: (b.waitingForDecision | countText: 'home.specialEducation.waiting'),
                      overdue:
                        (b.overdueConversations | countText: 'home.specialEducation.overdue'),
                    }
            "
          >
            @if (context.branches().length > 1) {
              <bdi class="branch">{{ nameOf(b.branchId) }}</bdi>
            }
          </app-home-line>
        }
        @if (layout === 'dashboard') {
          <app-home-dashboard
            [data]="d"
            [tasks]="tasks()"
            [branchNames]="branchNames()"
            (retry)="load()"
          />
        } @else if (!isSupervisor()) {
          <app-home-queue
            [data]="d"
            [tasks]="tasks()"
            [mode]="layout === 'parent' ? 'parent' : 'staff'"
            (retry)="load()"
          />
        } @else {
          @if (tasks().length || hasUnknownTasks()) {
            <app-home-queue
              class="block"
              [data]="d"
              [tasks]="tasks()"
              mode="tasks"
              (retry)="load()"
            />
          }
          @if (d.careTeamStudents.items.length || d.failed.includes('careTeamStudents')) {
            <app-care-team-students
              [students]="d.careTeamStudents"
              [failed]="d.failed.includes('careTeamStudents')"
              (retry)="load()"
            />
          }
        }
      } @else {
        <app-skeleton kind="list" />
      }
    }
  `,
  styles: `
    .branch {
      color: var(--color-text-secondary);
      font-weight: 400;
    }
    .block {
      display: block;
      margin-block-end: 16px;
    }
  `,
})
export class HomePage implements OnInit {
  private readonly api = inject(HomeApi);
  private readonly auth = inject(AuthService);
  protected readonly context = inject(BranchContextService);
  private readonly badges = inject(NavBadgesService);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = inject(LanguageService).code;
  private readonly translations = translationChanges();

  protected readonly layout = homeLayout(this.auth);
  protected readonly data = signal<HomeData | null>(null);
  /** Whoever holds sessions has a role of the care team, a Supervisor too. */
  protected readonly canHoldSessions = computed(
    () => this.layout !== 'parent' && this.context.holdsRole(CARE_TEAM_ROLES),
  );
  /** Their page is the overview, and their own sessions are one line. For everybody else the Today list is on top. */
  protected readonly isSupervisor = computed(() => this.context.holdsRole(SUPERVISOR_ROLES));
  /** Their page has the branches, also when they are the Supervisor of one too. */
  protected readonly isHead = computed(() => this.context.holdsRole(HEAD_SUPERVISOR));
  protected readonly supervised = computed(() => supervisedBranch(this.context));
  /** The branch whose overview is on the page. */
  protected readonly overviewOf = computed(() =>
    this.isHead() ? null : (this.supervised()?.id ?? null),
  );
  /** As it was read last. */
  protected readonly overview = signal<OverviewRead | null>(null);
  /** Those that a Supervisor can turn to. */
  protected readonly otherBranches = computed(() =>
    this.isHead()
      ? []
      : (this.data()?.overviewBranches ?? []).filter(
          (b) => b.canDecide && b.branchId !== this.overviewOf(),
        ),
  );
  /** Those that the user manages, coordinates or administers have a sentence each, unless the table of branches has their numbers, or the overview itself is here. */
  protected readonly readBranches = computed(() => {
    const d = this.data();
    if (!d || hasSpecialEducation(d, this.context)) return [];
    const read = this.context.branches().filter(readsOverview);
    return d.overviewBranches.filter(
      (b) =>
        b.students &&
        b.branchId !== this.overviewOf() &&
        !this.otherBranches().includes(b) &&
        read.some(({ id }) => id === b.branchId),
    );
  });
  /** A session that they run takes the whole page. */
  protected readonly isFilled = signal(false);
  protected readonly sessionsLeft = signal(0);

  protected readonly branchNames = computed(() => {
    const names = new Map<string, Bilingual>();
    for (const b of this.context.branches()) {
      names.set(b.id, { ar: b.nameAr, en: b.nameEn });
    }
    for (const b of this.data()?.overview?.branches ?? []) {
      names.set(b.id, { ar: b.nameAr, en: b.nameEn });
    }
    return names;
  });

  protected readonly tasks = computed<HomeTask[]>(() => {
    const d = this.data();
    return d ? buildTasks(d, this.branchNames()) : [];
  });

  /** Some could not be read, so nobody knows how many there are. */
  protected readonly hasUnknownTasks = computed(() => {
    const d = this.data();
    return !!d && tasksFailed(d);
  });

  /** What has a line at the top, which is not there when there is nothing to say, so a failure is said in its place. */
  protected readonly lineParts = computed<{ name: HomePart; textKey: string }[]>(() => [
    { name: 'classAccommodations', textKey: 'home.failed.accommodations' },
    { name: 'sessionStudents', textKey: 'home.failed.mySessions' },
    // The API tells it to them only.
    ...(this.context.holdsRole(ACADEMIC_COORDINATOR)
      ? [{ name: 'education' as const, textKey: 'home.failed.specializations' }]
      : []),
  ]);

  protected readonly greeting = computed(() => {
    this.translations();
    this.lang();
    const user = this.auth.user();
    const full = (this.lang() === 'en' ? user?.fullNameEn : null) ?? user?.fullName ?? '';
    return this.transloco.translate('home.greeting', { name: isolated(full.split(' ')[0]) });
  });

  protected readonly subtitle = computed(() => {
    this.translations();
    const lang = this.lang();
    const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    const count = this.tasks().length;
    // The local (Riyadh) date, not UTC: between midnight and 3 AM UTC is still yesterday (review finding 7).
    const today = isoDay(new Date());
    const late = this.tasks().filter((t) => t.due !== null && t.due < today).length;
    if (this.isSupervisor()) {
      // What waits stands on the page. Who has several branches reads here which one it shows.
      const shown = this.context.branches().length > 1 ? this.overviewOf() : null;
      const branch = shown && this.nameOf(shown);
      return [branch && isolated(branch), date].filter(Boolean).join(' · ');
    }
    const scope = this.layout === 'dashboard' ? this.scope() : null;
    const parts = [scope, date];
    if (this.data() && !this.hasUnknownTasks()) {
      const tasks = countText('home.tasksCount', count, lang, (key, params) =>
        this.transloco.translate(key, params),
      );
      parts.push(
        count === 0
          ? this.transloco.translate('home.noTasks')
          : late
            ? this.transloco.translate('home.tasksLate', { tasks, late })
            : tasks,
      );
    }
    return parts.filter(Boolean).join(' · ');
  });

  /** The subtitle's place: the one branch the numbers come from, or how many (review finding 3). */
  private scope(): string {
    const shown = this.data() ? shownBranches(this.data()!) : new Set<string>();
    if (shown.size > 1) {
      return this.transloco.translate('home.kpi.inBranches', { n: shown.size });
    }
    const id = shown.size === 1 ? [...shown][0] : this.context.activeBranchId();
    const name = id && this.nameOf(id);
    return name ? isolated(name) : this.transloco.translate('home.allBranches');
  }

  protected nameOf(branchId: string): string | undefined {
    return this.branchNames().get(branchId)?.[this.lang()];
  }

  private readonly asked = new Subject<void>();

  constructor() {
    this.asked
      .pipe(
        // An answer from before the last change is dropped.
        switchMap(() => (this.layout === 'parent' ? this.api.parent() : this.api.staff())),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.data.set(d));
    effect(() => {
      const d = this.data();
      if (!d) return;
      // The count at Home is the number that stands on the page.
      const shown = this.overview();
      const overviewBranches = d.overviewBranches.map((b) =>
        b.branchId === shown?.branchId ? { ...b, waitingForDecision: shown.waitingForDecision } : b,
      );
      this.badges.set(badgeCounts({ ...d, overviewBranches }, this.context));
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.asked.next();
  }

  protected fill(isFilled: boolean): void {
    this.isFilled.set(isFilled);
    // It leaves the page, and is read anew when it comes back.
    if (isFilled) this.overview.set(null);
  }
}
