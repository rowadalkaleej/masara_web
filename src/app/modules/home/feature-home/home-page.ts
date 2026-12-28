import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  CARE_TEAM_ROLES,
  LanguageService,
  NavBadgesService,
} from '@core';
import { PageHeader, translationChanges } from '@shared';
import { HomeApi, SUPERVISOR_ROLES } from '../data-access/home.api';
import { HomeData } from '../data-access/models';
import { HomeLayout, homeLayout } from '../data-access/layout';
import { badgeCounts, shownBranches } from '../data-access/view';
import { Bilingual, HomeTask, buildTasks, isoDay } from '../data-access/tasks';
import { ClassAccommodationsLine } from './class-accommodations-line';
import { HomeDashboard } from './home-dashboard';
import { HomeLine } from './home-line';
import { HomeQueue } from './home-queue';
import { TodayOutlet } from './today-outlet';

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
    PageHeader,
    TranslocoPipe,
    ClassAccommodationsLine,
    HomeDashboard,
    HomeLine,
    HomeQueue,
    TodayOutlet,
  ],
  template: `
    @if (!isFilled()) {
      <app-page-header [title]="greeting()" [subtitle]="subtitle()" />
    }
    @if (canHoldSessions()) {
      <app-today-outlet
        [hasList]="!isSupervisor()"
        (filled)="isFilled.set($event)"
        (left)="sessionsLeft.set($event)"
        (changed)="load()"
      />
    }
    @if (isFilled()) {
      <!-- The session that runs is all there is. -->
    } @else if (data(); as d) {
      @if (isSupervisor() && sessionsLeft()) {
        <app-home-line
          link="/iep/today"
          icon="today"
          textKey="home.sessionsLeft"
          [count]="sessionsLeft()"
        />
      }
      @if (d.classAccommodations.length) {
        <app-class-accommodations-line [students]="d.classAccommodations" />
      }
      @if (d.sessionStudents) {
        <app-home-line
          class="my-sessions"
          link="/iep/sessions"
          icon="event_note"
          textKey="home.mySessions"
          [count]="d.sessionStudents"
        />
      }
      @for (b of d.education?.withoutSpecialization; track b.branchId) {
        <app-home-line
          class="without-specialization"
          link="/education/staff-without-specialization"
          [queryParams]="{ inBranch: b.branchId }"
          icon="psychology"
          textKey="home.withoutSpecialization"
          [count]="b.count"
        >
          @if (context.branches().length > 1) {
            <bdi class="branch">{{ nameOf(b.branchId) }}</bdi>
          }
        </app-home-line>
      }
      @switch (layout) {
        @case ('dashboard') {
          <app-home-dashboard [data]="d" [tasks]="tasks()" [branchNames]="branchNames()" />
        }
        @default {
          <app-home-queue [data]="d" [tasks]="tasks()" [parent]="layout === 'parent'" />
        }
      }
    } @else {
      <p class="loading" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    .loading,
    .branch {
      color: var(--color-text-secondary);
    }
    .branch {
      font-weight: 400;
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
  /** Their own sessions are one line. For everybody else the Today list is on top. */
  protected readonly isSupervisor = computed(() => this.context.holdsRole(SUPERVISOR_ROLES));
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

  protected readonly greeting = computed(() => {
    this.translations();
    this.lang();
    const user = this.auth.user();
    const full = (this.lang() === 'en' ? user?.fullNameEn : null) ?? user?.fullName ?? '';
    return this.transloco.translate('home.greeting', { name: full.split(' ')[0] });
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
    const scope = this.layout === 'dashboard' ? this.scope() : null;
    const parts = [scope, date];
    if (this.data()) {
      parts.push(
        count === 0
          ? this.transloco.translate('home.noTasks')
          : late
            ? this.transloco.translate('home.tasksLate', { count, late })
            : this.transloco.translate('home.tasksCount', { count }),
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
    return (id && this.nameOf(id)) || this.transloco.translate('home.allBranches');
  }

  protected nameOf(branchId: string): string | undefined {
    return this.branchNames().get(branchId)?.[this.lang()];
  }

  constructor() {
    effect(() => {
      const d = this.data();
      if (d) {
        this.badges.set(badgeCounts(d));
      }
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    (this.layout === 'parent' ? this.api.parent() : this.api.staff()).subscribe((d) =>
      this.data.set(d),
    );
  }
}
