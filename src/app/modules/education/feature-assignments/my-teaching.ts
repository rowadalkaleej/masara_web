import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService, BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionApis,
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
  TextLangDirective,
  joinNames,
} from '@shared';
import { map } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectTermItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import { groupNames, injectNameOf, partsOf, readDefinitionNames } from '../ui/branch-scope';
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
    TextLangDirective,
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
            <app-tag tone="information"
              ><bdi>{{ s | localName }}</bdi></app-tag
            >
          }
          @for (g of m.grades; track g.id) {
            <app-tag tone="neutral"
              ><bdi>{{ g | localName }}</bdi></app-tag
            >
          }
          @if (!m.subjects.length && !m.grades.length) {
            <span class="muted">—</span>
          }
        </div>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'education.myTeaching.assignments' | transloco }}</h2>
        @if (m.assignments.length) {
          @if (names.failed()) {
            <app-load-failed textKey="education.namesFailed" (retry)="names.reload()" />
          }
          <app-data-table
            [name]="'education.myTeaching.assignments' | transloco"
            [columns]="columns()"
            [items]="m.assignments"
            [paginated]="false"
          >
            <ng-template #cell let-row let-column="column">
              @switch (column.field) {
                @case ('grade') {
                  <bdi>{{ nameOf(grades, row.gradeId) }}</bdi>
                }
                @case ('subject') {
                  @if (row.kind === 'ClassTeacher') {
                    <em>{{ 'education.assignments.kinds.ClassTeacher' | transloco }}</em>
                  } @else {
                    <bdi>{{ nameOf(subjects, row.subjectId) }}</bdi>
                  }
                }
                @case ('group') {
                  <bdi>{{ groupName(row.groupId) }}</bdi>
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
  private readonly auth = inject(AuthService);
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
    joinNames([localName(this.lang(), t.nameAr, t.nameEn), this.yearName(t)], ' · ');
  protected readonly termId = computed(
    () => this.picked() ?? defaultYearAndTerm(this.terms.value() ?? []).termId,
  );
  private readonly term = computed(
    () => this.terms.value()?.find((t) => t.id === this.termId()) ?? null,
  );
  protected readonly nameOf = injectNameOf();
  protected readonly grades = Loaded.now(() => readDefinitionNames(this.apis, 'education.grade'));
  protected readonly subjects = Loaded.now(() =>
    readDefinitionNames(this.apis, 'education.subject'),
  );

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

  private readonly groups = Loaded.following(() => {
    const branchId = this.context.activeBranchId();
    const academicYearId = this.term()?.academicYearId;
    return branchId && academicYearId && this.auth.hasPermission(P.groupsView)
      ? this.api.allGroups(branchId, academicYearId).pipe(map(groupNames))
      : null;
  });
  protected readonly names = partsOf(this.grades, this.subjects, this.groups);

  protected yearName(t: GradeSubjectTermItem): string {
    return this.lang() === 'ar' ? t.yearNameAr : t.yearNameEn;
  }

  protected groupName(id: string | null): string {
    return id
      ? this.nameOf(this.groups, id)
      : this.transloco.translate('education.assignments.wholeGrade');
  }
}
