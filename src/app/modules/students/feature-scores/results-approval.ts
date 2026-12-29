import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  ListSelect,
  Loaded,
  LocalNamePipe,
  PageHeader,
  translationChanges,
} from '@shared';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { YearResults } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe, studentsErrorKey } from '../ui/student-ui';
import { YearResultDialog, YearResultDialogData } from '../ui/year-result-dialog';

interface Row {
  student: { id: string; fullNameAr: string; fullNameEn: string | null };
  year: YearResults | null;
}

/**
 * Results approval (S16) for a group and year: each student's calculated average, general grade and outcome, with
 * the year result's state. Open one to set conduct and outcome, approve it, then publish it to the parents. Term
 * marks are approved and published on the score entry sheet.
 */
@Component({
  selector: 'app-results-approval',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    LocalNamePipe,
    StudentNamePipe,
    StatusTag,
    MatButton,
    MatIcon,
    ListSelect,
    DataTable,
    EmptyState,
  ],
  template: `
    <app-page-header
      [title]="'students.approval.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('students.noBranch' | transloco)"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.year' | transloco
        }}</span>
        <app-list-select
          inputId="results-year"
          [ngModel]="yearId()"
          (ngModelChange)="yearId.set($event)"
          [list]="years"
          [label]="'students.fields.year' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.group' | transloco
        }}</span>
        <app-list-select
          inputId="results-group"
          [ngModel]="groupId()"
          (ngModelChange)="groupId.set($event)"
          [list]="groups"
          [label]="'students.fields.group' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <a matButton routerLink="/students/scores"
        ><mat-icon svgIcon="edit_note" /> {{ 'students.scores.title' | transloco }}</a
      >
    </div>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <app-data-table [columns]="columns()" [items]="rows()" [paginated]="false">
      <ng-template #cell let-row let-column="column">
        @let r = asRow(row);
        @switch (column.field) {
          @case ('name') {
            <a [routerLink]="['/students', r.student.id]">{{ r.student | studentName }}</a>
          }
          @case ('average') {
            {{ num(r.year?.result?.average ?? r.year?.calculated?.average) }}
          }
          @case ('generalGrade') {
            @if (r.year?.result?.generalGrade ?? r.year?.calculated?.generalGrade; as g) {
              {{ g | localName }}
            } @else {
              —
            }
          }
          @case ('outcome') {
            {{
              r.year?.result?.result
                ? ('students.outcomes.' + r.year!.result!.result | transloco)
                : '—'
            }}
          }
          @case ('status') {
            @if (r.year?.result; as y) {
              <app-status-tag [status]="y.publishedAt ? 'Published' : y.status" />
            } @else if (r.year && !r.year.calculated.complete) {
              <span class="muted">{{ 'students.results.incompleteShort' | transloco }}</span>
            } @else {
              —
            }
          }
          @case ('actions') {
            @if (r.year; as y) {
              <button matButton type="button" (click)="open(y)">
                {{ 'students.approval.open' | transloco }}
              </button>
            }
          }
        }
      </ng-template>
      <app-empty-state
        empty
        [title]="(groupId() ? 'students.scores.noStudents' : 'students.approval.pick') | transloco"
      />
    </app-data-table>
  `,
})
export class ResultsApproval {
  private readonly api = inject(StudentsApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly branch = this.context.activeBranch;
  protected readonly yearId = signal('');
  protected readonly groupId = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly reload = signal(0);

  protected readonly years = Loaded.now(() => this.api.years());
  protected readonly groups = Loaded.following(() => {
    const [branchId, yearId] = [this.context.activeBranchId(), this.yearId()];
    return branchId && yearId ? this.api.groups(branchId, yearId).pipe(map((p) => p.items)) : null;
  });
  protected readonly rows = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.yearId),
      toObservable(this.groupId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([branchId, yearId, groupId]) => {
        if (!branchId || !yearId || !groupId) return of([] as Row[]);
        // One request for the whole group (review fix: one per student before, and at most 100 students).
        return this.api.groupResults(groupId).pipe(
          map((list) =>
            list.map((r): Row => ({
              student: { id: r.studentId, fullNameAr: r.fullNameAr, fullNameEn: r.fullNameEn },
              year: r.year,
            })),
          ),
          catchError((e: ApiError) => {
            this.error.set(studentsErrorKey(e));
            return of([] as Row[]);
          }),
        );
      }),
    ),
    { initialValue: [] as Row[] },
  );

  /** The template of a cell does not know the type of its row. */
  protected readonly asRow = (row: Row) => row;
  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'name', header: t('students.fields.name') },
      { field: 'average', header: t('students.results.average'), numeric: true },
      { field: 'generalGrade', header: t('students.results.generalGrade') },
      { field: 'outcome', header: t('students.results.outcome') },
      { field: 'status', header: t('students.fields.status'), width: '8rem' },
      { field: 'actions', header: t('common.actions'), numeric: true },
    ];
  });

  constructor() {
    effect(() => {
      const years = this.years.value() ?? [];
      const active = years.find((y) => y.status === 'Active') ?? years[0];
      if (active && !this.yearId()) this.yearId.set(active.id);
    });
  }

  protected num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : String(Math.round(v * 100) / 100);
  }

  protected open(year: YearResults): void {
    this.dialog
      .open<YearResultDialog, YearResultDialogData>(YearResultDialog, {
        width: '44rem',
        maxWidth: 'calc(100vw - 32px)',
        data: { year, canApprove: this.auth.hasPermission(SP.resultsApprove) },
      })
      .afterClosed()
      .subscribe(() => this.reload.update((n) => n + 1));
  }
}
