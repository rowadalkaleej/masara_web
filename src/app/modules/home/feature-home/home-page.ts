import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService, BranchContextService, LanguageService, NavBadgesService } from '@core';
import { PageHeader, translationChanges } from '@shared';
import { HomeApi } from '../data-access/home.api';
import { HomeData } from '../data-access/models';
import { HP } from '../data-access/permissions';
import { Bilingual, HomeTask, buildTasks } from '../data-access/tasks';
import { HomeDashboard } from './home-dashboard';
import { HomeQueue } from './home-queue';

/** Which home a user gets (role dashboards, lotfi's pick): D1 for those who approve (managers, coordinators,
 * supervisors), the D3 work queue for everyone else, and the queue's parent version for parents. */
export type HomeLayout = 'dashboard' | 'queue' | 'parent';

export function homeLayout(
  auth: Pick<AuthService, 'hasPermission' | 'hasPermissionAny'>,
): HomeLayout {
  if (auth.hasPermission(HP.myChildren) && !auth.hasPermission(HP.branchesView)) {
    return 'parent';
  }
  return auth.hasPermissionAny([HP.resultsApprove, HP.evaluationsApprove]) ? 'dashboard' : 'queue';
}

/**
 * The signed-in user's home (role dashboards W0–W5): a greeting in the title bar, then the layout for their roles,
 * filled with only what those roles reach. Also feeds the menu's counts.
 */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe, HomeDashboard, HomeQueue],
  template: `
    <app-page-header [title]="greeting()" [subtitle]="subtitle()" />
    @if (data(); as d) {
      @switch (layout) {
        @case ('dashboard') {
          <app-home-dashboard
            [data]="d"
            [tasks]="tasks()"
            [branchNames]="branchNames()"
            [managesResults]="managesResults"
          />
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
    .loading {
      color: var(--color-text-secondary);
    }
  `,
})
export class HomePage implements OnInit {
  private readonly api = inject(HomeApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly badges = inject(NavBadgesService);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = inject(LanguageService).code;
  private readonly translations = translationChanges();

  protected readonly layout = homeLayout(this.auth);
  protected readonly managesResults = this.auth.hasPermission(HP.resultsApprove);
  protected readonly data = signal<HomeData | null>(null);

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
    const today = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    const count = this.tasks().length;
    const late = this.tasks().filter(
      (t) => t.due !== null && t.due < new Date().toISOString().slice(0, 10),
    ).length;
    const scope =
      this.layout === 'dashboard'
        ? (this.context.activeBranch()?.[lang === 'ar' ? 'nameAr' : 'nameEn'] ??
          this.transloco.translate('home.allBranches'))
        : null;
    const parts = [scope, today];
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

  ngOnInit(): void {
    (this.layout === 'parent' ? this.api.parent() : this.api.staff()).subscribe((d) => {
      this.data.set(d);
      this.updateBadges(d);
    });
  }

  /** Counts for the menu: score entry, results, evaluation tasks, the parent's children. */
  private updateBadges(d: HomeData): void {
    const sum = (values: (number | null | undefined)[]) =>
      values.reduce<number>((n, v) => n + (v ?? 0), 0);
    this.badges.set({
      '/students/scores':
        (d.students?.teaching ?? []).filter((t) => t.entered < t.students).length +
        sum((d.students?.branches ?? []).map((b) => b.sheetsToApprove)),
      '/students/results': sum((d.students?.branches ?? []).map((b) => b.yearResultsToApprove)),
      '/diagnosis/tasks': d.sections.length,
      '/diagnosis': (d.diagnosis?.toDecide.length ?? 0) + (d.diagnosis?.suspected.length ?? 0),
      '/my-children': d.questionnaires.length,
    });
  }
}
