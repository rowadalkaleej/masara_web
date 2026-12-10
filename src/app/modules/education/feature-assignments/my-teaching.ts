import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionSummary,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  Tag,
} from '@shared';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectTermItem, GroupItem, MyTeaching } from '../data-access/models';
import { definitionNames } from '../ui/branch-scope';
import { defaultYearAndTerm } from './assignments';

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
    MatFormField,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'education.myTeaching.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.assignments.term' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="termId()"
            (ngModelChange)="picked.set($event)"
            [attr.aria-label]="'education.assignments.term' | transloco"
            [placeholder]="'education.assignments.term' | transloco"
          >
            @for (t of terms(); track t.id) {
              <mat-option [value]="t.id">{{ t | localName }} · {{ yearName(t) }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (mine(); as m) {
      <section class="card">
        <h2 class="card-title">{{ 'education.teachers.specialization' | transloco }}</h2>
        <div class="chips">
          @for (s of m.subjects; track s.id) {
            <app-tag tone="primary">{{ s | localName }}</app-tag>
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
          <table class="mine">
            <thead>
              <tr>
                <th scope="col">{{ 'education.fields.grade' | transloco }}</th>
                <th scope="col">{{ 'education.fields.subject' | transloco }}</th>
                <th scope="col">{{ 'education.assignments.group' | transloco }}</th>
                <th scope="col">{{ 'education.assignments.role' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (a of m.assignments; track a.id) {
                <tr>
                  <td>{{ name(grades(), a.gradeId) }}</td>
                  <td>
                    @if (a.kind === 'ClassTeacher') {
                      <em>{{ 'education.assignments.kinds.ClassTeacher' | transloco }}</em>
                    } @else {
                      {{ name(subjects(), a.subjectId) }}
                    }
                  </td>
                  <td>{{ groupName(a.groupId) }}</td>
                  <td>{{ 'education.assignments.roles.' + a.role | transloco }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <app-empty-state [title]="'education.myTeaching.empty' | transloco" />
        }
      </section>
    }
  `,
  styles: `
    .chips {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .mine {
      inline-size: 100%;
      border-collapse: collapse;
    }
    .mine th,
    .mine td {
      padding: 8px 12px;
      text-align: start;
      border-block-end: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class MyTeachingPage {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);

  protected readonly branch = this.context.activeBranch;
  protected readonly picked = signal<string | null>(null);
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly terms = toSignal(
    this.api.gradeSubjectTerms().pipe(catchError(() => of([] as GradeSubjectTermItem[]))),
    { initialValue: [] as GradeSubjectTermItem[] },
  );
  protected readonly termId = computed(
    () => this.picked() ?? defaultYearAndTerm(this.terms()).termId,
  );
  private readonly term = computed(() => this.terms().find((t) => t.id === this.termId()) ?? null);
  protected readonly grades = toSignal(definitionNames(this.apis, 'education.grade'), {
    initialValue: new Map(),
  });
  protected readonly subjects = toSignal(definitionNames(this.apis, 'education.subject'), {
    initialValue: new Map(),
  });

  protected readonly mine = toSignal(
    combineLatest([toObservable(this.context.activeBranchId), toObservable(this.term)]).pipe(
      switchMap(([branchId, term]) =>
        branchId
          ? this.api
              .myTeaching(branchId, term?.academicYearId ?? null, term?.id ?? null)
              .pipe(catchError(() => of(null as MyTeaching | null)))
          : of(null),
      ),
    ),
    { initialValue: null },
  );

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
