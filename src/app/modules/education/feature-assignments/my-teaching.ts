import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionApis,
  DefinitionSummary,
  EmptyState,
  ListSelect,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  Tag,
  localName,
  translationChanges,
} from '@shared';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectTermItem, GroupItem } from '../data-access/models';
import { definitionNames } from '../ui/branch-scope';
import { defaultYearAndTerm } from './assignments';
import { EDUCATION_ABOVE } from '../ui/pages-above';

/** "My teaching" (teachers plan WT4): the signed-in teacher's specialization and assignments in the active branch. */
@Component({
  selector: 'app-my-teaching',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    EmptyState,
    Tag,
    ListSelect,
    DataTable,
    LoadFailed,
    Skeleton,
  ],
  template: `
    <app-page-header
      [title]="'education.myTeaching.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.term' | transloco
        }}</span>
        <app-list-select
          inputId="mt-term"
          [ngModel]="termId()"
          (ngModelChange)="picked.set($event)"
          [list]="terms"
          [textOf]="termText"
          [label]="'education.assignments.term' | transloco"
          [placeholder]="'common.choose' | transloco"
          emptyKey="education.gradeSubjects.noTerms"
        />
      </div>
    </div>
    @if (mine.failed()) {
      <app-load-failed (retry)="tryAgain()" />
    } @else if (mine.value(); as m) {
      <section class="card">
        <h2 class="card-title">{{ 'education.teachers.specialization' | transloco }}</h2>
        <div class="chips">
          @for (s of m.subjects; track s.id) {
            <app-tag tone="information">{{ s | localName }}</app-tag>
          }
          @for (g of m.grades; track g.id) {
            <app-tag tone="neutral">{{ g | localName }}</app-tag>
          }
          @if (!m.subjects.length && !m.grades.length) {
            <span class="muted">—</span>
          }
        </div>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'education.myTeaching.assignments' | transloco }}</h2>
        @if (m.assignments.length) {
          <app-data-table [columns]="columns()" [items]="m.assignments" [paginated]="false">
            <ng-template #cell let-row let-column="column">
              @switch (column.field) {
                @case ('grade') {
                  {{ name(grades(), row.gradeId) }}
                }
                @case ('subject') {
                  @if (row.kind === 'ClassTeacher') {
                    <em>{{ 'education.assignments.kinds.ClassTeacher' | transloco }}</em>
                  } @else {
                    {{ name(subjects(), row.subjectId) }}
                  }
                }
                @case ('group') {
                  {{ groupName(row.groupId) }}
                }
                @case ('role') {
                  {{ 'education.assignments.roles.' + row.role | transloco }}
                }
              }
            </ng-template>
          </app-data-table>
        } @else {
          <app-empty-state [title]="'education.myTeaching.empty' | transloco" />
        }
      </section>
    } @else if (branch()) {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .chips {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class MyTeachingPage {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);
  protected readonly above = [EDUCATION_ABOVE];
  private readonly translations = translationChanges();

  protected readonly branch = this.context.activeBranch;
  protected readonly picked = signal<string | null>(null);
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly terms = Loaded.now(() => this.api.gradeSubjectTerms());
  protected readonly termText = (t: GradeSubjectTermItem) =>
    `${localName(this.lang(), t.nameAr, t.nameEn)} · ${this.yearName(t)}`;
  protected readonly termId = computed(
    () => this.picked() ?? defaultYearAndTerm(this.terms.value() ?? []).termId,
  );
  private readonly term = computed(
    () => this.terms.value()?.find((t) => t.id === this.termId()) ?? null,
  );
  protected readonly grades = toSignal(definitionNames(this.apis, 'education.grade'), {
    initialValue: new Map(),
  });
  protected readonly subjects = toSignal(definitionNames(this.apis, 'education.subject'), {
    initialValue: new Map(),
  });

  protected readonly mine = Loaded.following(() => {
    const branchId = this.context.activeBranchId();
    const term = this.term();
    // The term says of which year: it comes first, unless the terms could not be read.
    return branchId && !this.terms.loading()
      ? this.api.myTeaching(branchId, term?.academicYearId ?? null, term?.id ?? null)
      : null;
  });

  /** The terms too when they failed: my teaching follows them. */
  protected tryAgain(): void {
    (this.terms.failed() ? this.terms : this.mine).reload();
  }

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'grade', header: t('education.fields.grade') },
      { field: 'subject', header: t('education.fields.subject') },
      { field: 'group', header: t('education.assignments.group') },
      { field: 'role', header: t('education.assignments.role') },
    ];
  });

  private readonly groups = toSignal(
    combineLatest([toObservable(this.context.activeBranchId), toObservable(this.term)]).pipe(
      switchMap(([branchId, term]) =>
        branchId && term
          ? this.api
              .groups({ branchId, academicYearId: term.academicYearId, page: 1, pageSize: 200 })
              .pipe(
                map((p) => new Map(p.items.map((g) => [g.id, g]))),
                catchError(() => of(new Map<string, GroupItem>())),
              )
          : of(new Map<string, GroupItem>()),
      ),
    ),
    { initialValue: new Map<string, GroupItem>() },
  );

  protected yearName(t: GradeSubjectTermItem): string {
    return this.lang() === 'ar' ? t.yearNameAr : t.yearNameEn;
  }

  protected name(names: Map<string, DefinitionSummary>, id: string | null): string {
    const row = id ? names.get(id) : undefined;
    return row ? (this.lang() === 'ar' ? row.nameAr : row.nameEn) : '—';
  }

  protected groupName(id: string | null): string {
    if (!id) return this.transloco.translate('education.assignments.wholeGrade');
    const g = this.groups().get(id);
    return g ? `${g.code} · ${this.lang() === 'ar' ? g.nameAr : g.nameEn}` : '…';
  }
}
