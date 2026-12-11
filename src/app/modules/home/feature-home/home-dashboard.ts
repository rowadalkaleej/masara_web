import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BranchContextService, LanguageService } from '@core';
import { AppDatePipe, DataTable, DataTableColumn, EmptyState, translationChanges } from '@shared';
import { HomeData } from '../data-access/models';
import { BranchNames, HomeTask, summarizeTasks } from '../data-access/tasks';
import { KpiTile } from '../ui/kpi-tile';
import { TaskRow } from '../ui/task-row';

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
  evaluations: number | null;
  toApprove: number | null;
}

/**
 * Option D1 (role dashboards): number tiles, a main table and "needs my action", the same frame for every role that
 * oversees others. Those who approve results get their branches (or, in one branch, its grades); the others (the
 * supervisor) get the evaluations waiting for their decision.
 */
@Component({
  selector: 'app-home-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, RouterLink, DataTable, EmptyState, KpiTile, TaskRow, AppDatePipe],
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
        [value]="tasks().length"
        [hint]="'home.kpi.waitingHint' | transloco"
        [action]="tasks().length > 0"
      />

      <section class="card s8 flush">
        <header class="hd">
          <h2>{{ mainTitle() | transloco }}</h2>
          @if (mode() === 'branches') {
            <a routerLink="/organization/branches">{{ 'home.links.allBranches' | transloco }}</a>
          } @else if (mode() === 'evaluations') {
            <a routerLink="/diagnosis/tasks">{{ 'home.links.allEvaluations' | transloco }}</a>
          } @else {
            <a routerLink="/students">{{ 'home.links.allStudents' | transloco }}</a>
          }
        </header>
        @switch (mode()) {
          @case ('branches') {
            <app-data-table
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
                    {{ row.name }}
                  }
                  @case ('manager') {
                    {{ row.manager }}
                  }
                  @default {
                    {{ row[column.field] ?? '—' }}
                  }
                }
              </ng-template>
              <app-empty-state empty [title]="'home.empty.branches' | transloco" />
            </app-data-table>
          }
          @case ('grades') {
            <app-data-table
              [columns]="gradeColumns()"
              [items]="gradeRows()"
              [totalCount]="gradeRows().length"
              [paginated]="false"
              [pageSize]="gradeRows().length || 10"
              dataKey="gradeId"
            >
              <ng-template #cell let-row let-column="column">
                @if (column.field === 'grade') {
                  {{ lang() === 'ar' ? row.gradeNameAr : row.gradeNameEn }}
                } @else {
                  {{ row.students }}
                }
              </ng-template>
              <app-empty-state empty [title]="'home.empty.grades' | transloco" />
            </app-data-table>
          }
          @default {
            <app-data-table
              [columns]="evaluationColumns()"
              [items]="evaluations()"
              [totalCount]="evaluations().length"
              [paginated]="false"
              [pageSize]="evaluations().length || 10"
              dataKey="evaluationId"
            >
              <ng-template #cell let-row let-column="column">
                @switch (column.field) {
                  @case ('student') {
                    <a [routerLink]="['/diagnosis/evaluations', row.evaluationId]">{{
                      lang() === 'ar'
                        ? row.student.nameAr
                        : (row.student.nameEn ?? row.student.nameAr)
                    }}</a>
                  }
                  @case ('number') {
                    <bdi dir="ltr">{{ row.student.studentNumber }}</bdi>
                  }
                  @case ('branch') {
                    {{ branchName(row.student.branchId) }}
                  }
                  @case ('type') {
                    {{ lang() === 'ar' ? row.typeNameAr : row.typeNameEn }}
                  }
                  @case ('weakPoints') {
                    {{ row.weakPoints }}
                  }
                  @default {
                    {{ row.submittedAt | appDate }}
                  }
                }
              </ng-template>
              <app-empty-state empty [title]="'home.empty.evaluations' | transloco" />
            </app-data-table>
          }
        }
      </section>

      <section class="card s4 flush">
        <header class="hd">
          <h2>{{ 'home.needsAction' | transloco }}</h2>
        </header>
        @for (t of summary(); track t.kind + t.about.en) {
          <app-task-row [task]="t" [compact]="true" />
        } @empty {
          <app-empty-state [title]="'home.empty.tasks' | transloco" />
        }
      </section>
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
  /** Holds `students.results.approve`: oversees branches (manager, coordinator) rather than evaluations. */
  readonly managesResults = input(false);

  protected readonly lang = this.language.code;
  protected readonly summary = computed(() => summarizeTasks(this.tasks()));
  protected readonly evaluations = computed(() => this.data().diagnosis?.toDecide ?? []);

  protected readonly mode = computed<'branches' | 'grades' | 'evaluations'>(() => {
    const branches = this.data().students?.branches ?? [];
    if (!this.managesResults() || branches.length === 0) {
      return 'evaluations';
    }
    return branches.length > 1 ? 'branches' : 'grades';
  });

  protected readonly mainTitle = computed(
    () =>
      ({
        branches: 'home.main.branches',
        grades: 'home.main.grades',
        evaluations: 'home.main.evaluations',
      })[this.mode()],
  );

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
    const evaluationBranches = d.diagnosis?.branches ?? [];
    const list: Kpi[] = [];
    if (this.managesResults() && branches.length) {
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
    } else {
      if (d.diagnosis?.careTeamStudents != null) {
        list.push({
          icon: 'groups',
          label: this.t('home.kpi.careTeam'),
          value: d.diagnosis.careTeamStudents,
        });
      }
      if (evaluationBranches.length) {
        list.push({
          icon: 'assignment',
          label: this.t('home.kpi.evaluationsOpen'),
          value: sum(evaluationBranches.map((b) => b.inProgress)),
        });
      }
      list.push({
        icon: 'event',
        label: this.t('home.kpi.due'),
        value: d.diagnosis?.due.length ?? 0,
      });
    }
    if (list.length < 3 && evaluationBranches.length && this.managesResults()) {
      list.push({
        icon: 'assignment',
        label: this.t('home.kpi.evaluationsOpen'),
        value: sum(evaluationBranches.map((b) => b.inProgress + b.submitted)),
      });
    }
    return list.slice(0, 3);
  });

  protected readonly branchRows = computed<BranchRow[]>(() => {
    const d = this.data();
    const overview = new Map((d.overview?.branches ?? []).map((b) => [b.id, b]));
    const mine = new Map(this.context.branches().map((b) => [b.id, b]));
    const education = new Map((d.education?.branches ?? []).map((b) => [b.branchId, b]));
    const evaluations = new Map((d.diagnosis?.branches ?? []).map((b) => [b.branchId, b]));
    return (d.students?.branches ?? [])
      .map((b) => {
        const o = overview.get(b.branchId);
        const e = evaluations.get(b.branchId);
        const approve =
          b.sheetsToApprove === null && b.yearResultsToApprove === null
            ? null
            : (b.sheetsToApprove ?? 0) + (b.yearResultsToApprove ?? 0);
        return {
          id: b.branchId,
          code: o?.code ?? mine.get(b.branchId)?.code ?? '—',
          name: this.branchName(b.branchId),
          manager: o?.managerName ?? '—',
          students: b.active,
          staff: o?.userCount ?? null,
          groups: education.get(b.branchId)?.groups ?? null,
          evaluations: e ? e.inProgress + e.submitted : null,
          toApprove: approve,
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
    { field: 'evaluations', header: this.t('home.columns.evaluations'), numeric: true },
    { field: 'toApprove', header: this.t('home.columns.toApprove'), numeric: true },
  ]);

  protected readonly gradeColumns = computed<DataTableColumn[]>(() => [
    { field: 'grade', header: this.t('home.columns.grade') },
    { field: 'students', header: this.t('home.columns.students'), numeric: true },
  ]);

  protected readonly evaluationColumns = computed<DataTableColumn[]>(() => [
    { field: 'student', header: this.t('home.columns.student') },
    { field: 'number', header: this.t('home.columns.number') },
    { field: 'branch', header: this.t('home.columns.branch') },
    { field: 'type', header: this.t('home.columns.type') },
    { field: 'weakPoints', header: this.t('home.columns.weakPoints'), numeric: true },
    { field: 'submitted', header: this.t('home.columns.submitted') },
  ]);
}
