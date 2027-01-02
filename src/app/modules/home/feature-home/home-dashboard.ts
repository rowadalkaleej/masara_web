import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BranchContextService, LanguageService } from '@core';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  personName,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { HomeData, HomePart } from '../data-access/models';
import { BranchNames, HomeTask, summarizeTasks, tasksFailed } from '../data-access/tasks';
import { hasSpecialEducation } from '../data-access/view';
import { KpiTile } from '../ui/kpi-tile';
import { TaskRow } from '../ui/task-row';
import { CareTeamStudentsCard } from './care-team-students';

interface Kpi {
  icon: string;
  label: string;
  value: number;
  hint?: string;
}

interface BranchRow {
  id: string;
  code: string;
  name: string;
  manager: string;
  students: number;
  staff: number | null;
  groups: number | null;
  toApprove: number | null;
  /** Null without an overview, as of a deactivated branch. The same for the two after it. */
  specialEducation: number | null;
  waitingForSupervisor: number | null;
  overdueConversations: number | null;
}

/** The columns for whoever reads the overview of every branch. */
const SPECIAL_EDUCATION = ['specialEducation', 'waitingForSupervisor', 'overdueConversations'];

/**
 * Option D1 (role dashboards): number tiles, a main table and "needs my action", for those who approve
 * results: the table lists their branches or, in one branch, its grades. Someone who is on a care team too finds those
 * students below what needs action.
 */
@Component({
  selector: 'app-home-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    RouterLink,
    CareTeamStudentsCard,
    DataTable,
    EmptyState,
    KpiTile,
    LoadFailed,
    TaskRow,
    TextLangDirective,
  ],
  template: `
    <div class="grid">
      @for (k of kpis(); track k.label) {
        <app-kpi-tile
          class="s3"
          [icon]="k.icon"
          [label]="k.label"
          [value]="k.value"
          [hint]="k.hint"
        />
      }
      <app-kpi-tile
        class="s3"
        icon="pending_actions"
        [label]="'home.kpi.waiting' | transloco"
        [value]="failed() ? '—' : tasks().length"
        [hint]="'home.kpi.waitingHint' | transloco"
        [action]="tasks().length > 0"
      />

      @if (isMissing('overview') || isMissing('education')) {
        <app-load-failed class="s12" textKey="home.failed.numbers" (retry)="retry.emit()" />
      }

      <!-- The branches have too many columns to stand beside something. -->
      <section class="card flush" [class]="mode() === 'branches' ? 's12' : 's8'">
        <header class="hd">
          <h2>{{ mainTitle() | transloco }}</h2>
          @if (mode() === 'branches') {
            <a routerLink="/organization/branches">{{ 'home.links.allBranches' | transloco }}</a>
          } @else {
            <a routerLink="/students">{{ 'home.links.allStudents' | transloco }}</a>
          }
        </header>
        @switch (isMissing('students') ? 'failed' : mode()) {
          @case ('failed') {
            <app-load-failed class="failed" (retry)="retry.emit()" />
          }
          @case ('branches') {
            <app-data-table
              [name]="mainTitle() | transloco"
              [columns]="branchColumns()"
              [items]="branchRows()"
              [totalCount]="branchRows().length"
              [paginated]="false"
              [pageSize]="branchRows().length || 10"
            >
              <ng-template #cell let-row let-column="column">
                @switch (column.field) {
                  @case ('code') {
                    <a [routerLink]="['/organization/branches', row.id]" dir="ltr">{{
                      row.code
                    }}</a>
                  }
                  @case ('name') {
                    @if (row.specialEducation === null) {
                      <bdi>{{ row.name }}</bdi>
                    } @else {
                      <a [routerLink]="['/iep/overview', row.id]"
                        ><bdi>{{ row.name }}</bdi></a
                      >
                    }
                  }
                  @case ('manager') {
                    <bdi>{{ row.manager }}</bdi>
                  }
                  @default {
                    <bdi>{{ row[column.field] ?? '—' }}</bdi>
                  }
                }
              </ng-template>
              <app-empty-state empty [title]="'home.empty.branches' | transloco" />
            </app-data-table>
          }
          @default {
            <app-data-table
              [name]="mainTitle() | transloco"
              [columns]="gradeColumns()"
              [items]="gradeRows()"
              [totalCount]="gradeRows().length"
              [paginated]="false"
              [pageSize]="gradeRows().length || 10"
              dataKey="gradeId"
            >
              <ng-template #cell let-row let-column="column">
                @if (column.field === 'grade') {
                  <bdi>{{ lang() === 'ar' ? row.gradeNameAr : row.gradeNameEn }}</bdi>
                } @else {
                  {{ row.students }}
                }
              </ng-template>
              <app-empty-state empty [title]="'home.empty.grades' | transloco" />
            </app-data-table>
          }
        }
      </section>

      <div class="side" [class]="mode() === 'branches' ? 's12' : 's4'">
        <section class="card flush">
          <header class="hd">
            <h2>{{ 'home.needsAction' | transloco }}</h2>
          </header>
          @if (failed()) {
            <app-load-failed class="failed" textKey="home.failed.tasks" (retry)="retry.emit()" />
          }
          @if (summary().length) {
            <div role="list">
              @for (t of summary(); track $index) {
                <app-task-row [task]="t" [compact]="true" />
              }
            </div>
          } @else if (!failed()) {
            <app-empty-state [title]="'home.empty.tasks' | transloco" />
          }
        </section>
        @if (data().careTeamStudents.items.length || isMissing('careTeamStudents')) {
          <app-care-team-students
            [students]="data().careTeamStudents"
            [failed]="isMissing('careTeamStudents')"
            (retry)="retry.emit()"
          />
        }
      </div>
    </div>
  `,
  styleUrl: './home.css',
})
export class HomeDashboard {
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly context = inject(BranchContextService);
  private readonly translations = translationChanges();

  readonly data = input.required<HomeData>();
  readonly tasks = input.required<HomeTask[]>();
  readonly branchNames = input.required<BranchNames>();
  /** Something could not be read: everything is to be read again. */
  readonly retry = output<void>();

  protected readonly lang = this.language.code;
  /** Without a part that makes tasks, neither their number nor that there are none is known. */
  protected readonly failed = computed(() => tasksFailed(this.data()));
  protected readonly summary = computed(() => summarizeTasks(this.tasks()));

  protected readonly mode = computed<'branches' | 'grades'>(() =>
    (this.data().students?.branches ?? []).length > 1 ? 'branches' : 'grades',
  );

  protected readonly mainTitle = computed(
    () =>
      ({
        branches: 'home.main.branches',
        grades: 'home.main.grades',
      })[this.mode()],
  );

  protected isMissing(part: HomePart): boolean {
    return this.data().failed.includes(part);
  }

  protected branchName(id: string): string {
    const n = this.branchNames().get(id);
    return n ? (this.lang() === 'ar' ? n.ar : n.en) : '—';
  }

  private t(key: string, params?: Record<string, unknown>): string {
    this.translations();
    this.lang();
    return this.transloco.translate(key, params);
  }

  protected readonly kpis = computed<Kpi[]>(() => {
    const d = this.data();
    const sum = (values: (number | null | undefined)[]) =>
      values.reduce<number>((n, v) => n + (v ?? 0), 0);
    const branches = d.students?.branches ?? [];
    const list: Kpi[] = [];
    if (branches.length) {
      list.push({
        icon: 'groups',
        label: this.t('home.kpi.students'),
        value: sum(branches.map((b) => b.active)),
        hint:
          branches.length > 1
            ? this.t('home.kpi.inBranches', { n: branches.length })
            : this.branchName(branches[0].branchId),
      });
      if (d.overview) {
        list.push({
          icon: 'co_present',
          label: this.t('home.kpi.staff'),
          value: d.overview.userCount,
        });
      } else if (d.education?.branches.some((b) => b.teachers !== null)) {
        list.push({
          icon: 'co_present',
          label: this.t('home.kpi.teachers'),
          value: sum(d.education.branches.map((b) => b.teachers)),
        });
      }
      if (d.education?.branches.some((b) => b.groups !== null)) {
        list.push({
          icon: 'diversity_3',
          label: this.t('home.kpi.groups'),
          value: sum(d.education.branches.map((b) => b.groups)),
        });
      }
    }
    return list.slice(0, 3);
  });

  protected readonly branchRows = computed<BranchRow[]>(() => {
    const d = this.data();
    const overview = new Map((d.overview?.branches ?? []).map((b) => [b.id, b]));
    const mine = new Map(this.context.branches().map((b) => [b.id, b]));
    const education = new Map((d.education?.branches ?? []).map((b) => [b.branchId, b]));
    const special = new Map(
      (hasSpecialEducation(d, this.context) ? d.overviewBranches : []).map((b) => [b.branchId, b]),
    );
    return (d.students?.branches ?? [])
      .map((b) => {
        const o = overview.get(b.branchId);
        const approve =
          b.sheetsToApprove === null && b.yearResultsToApprove === null
            ? null
            : (b.sheetsToApprove ?? 0) + (b.yearResultsToApprove ?? 0);
        return {
          id: b.branchId,
          code: o?.code ?? mine.get(b.branchId)?.code ?? '—',
          name: this.branchName(b.branchId),
          // Only the overview says who manages a branch. The API refuses it to who works in some branches alone.
          manager: o
            ? o.managerName
              ? personName(this.language.code(), o.managerName, o.managerNameEn)
              : '—'
            : this.t('audit.nameUnavailable'),
          students: b.active,
          staff: o?.userCount ?? null,
          groups: education.get(b.branchId)?.groups ?? null,
          toApprove: approve,
          specialEducation: special.get(b.branchId)?.students ?? null,
          waitingForSupervisor: special.get(b.branchId)?.waitingForDecision ?? null,
          overdueConversations: special.get(b.branchId)?.overdueConversations ?? null,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  });

  protected readonly gradeRows = computed(() => this.data().students?.grades ?? []);

  protected readonly branchColumns = computed<DataTableColumn[]>(() => [
    { field: 'code', header: this.t('home.columns.code'), width: '6rem' },
    { field: 'name', header: this.t('home.columns.branch') },
    { field: 'manager', header: this.t('home.columns.manager') },
    { field: 'students', header: this.t('home.columns.students'), numeric: true },
    { field: 'staff', header: this.t('home.columns.staff'), numeric: true },
    { field: 'groups', header: this.t('home.columns.groups'), numeric: true },
    { field: 'toApprove', header: this.t('home.columns.toApprove'), numeric: true },
    ...(hasSpecialEducation(this.data(), this.context) ? SPECIAL_EDUCATION : []).map((field) => ({
      field,
      header: this.t(`home.columns.${field}`),
      numeric: true,
    })),
  ]);

  protected readonly gradeColumns = computed<DataTableColumn[]>(() => [
    { field: 'grade', header: this.t('home.columns.grade') },
    { field: 'students', header: this.t('home.columns.students'), numeric: true },
  ]);
}
