import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BranchContextService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  ListSelect,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  WaitsDirective,
  localName,
  translationChanges,
  TextLangDirective,
  named,
} from '@shared';
import { map } from 'rxjs';
import { GroupOption, YearOption, YearResults } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe } from '../ui/student-ui';
import { YearResultDialog, YearResultDialogData } from '../ui/year-result-dialog';

interface Row {
  /** Of the student, so that a row stays the same one when the list is read again. */
  id: string;
  fullNameAr: string;
  fullNameEn: string | null;
  canOpenFile: boolean;
  year: YearResults;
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
    WaitsDirective,
    ListSelect,
    DataTable,
    EmptyState,
    LoadFailed,
    TextLangDirective,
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
          (ngModelChange)="choose($event, null)"
          [list]="years"
          [textOf]="yearText()"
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
          (ngModelChange)="choose(yearId(), $event)"
          [list]="groups"
          [textOf]="groupText()"
          [label]="'students.fields.group' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <a matButton routerLink="/students/scores"
        ><mat-icon svgIcon="edit_note" /> {{ 'students.scores.title' | transloco }}</a
      >
    </div>
    @if (rows.failed()) {
      <app-load-failed (retry)="rows.reload()" />
    } @else {
      <app-data-table
        [name]="'students.approval.title' | transloco"
        [columns]="columns()"
        [items]="rows.value() ?? []"
        [loading]="rows.loading()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @let r = asRow(row);
          @switch (column.field) {
            @case ('name') {
              @if (r.canOpenFile) {
                <a [routerLink]="['/students', r.id]"
                  ><bdi>{{ r | studentName }}</bdi></a
                >
              } @else {
                <bdi>{{ r | studentName }}</bdi>
              }
            }
            @case ('average') {
              {{ num(r.year.result?.average ?? r.year.calculated.average) }}
            }
            @case ('generalGrade') {
              @if (r.year.result?.generalGrade ?? r.year.calculated.generalGrade; as g) {
                <bdi>{{ g | localName }}</bdi>
              } @else {
                —
              }
            }
            @case ('outcome') {
              {{
                r.year.result?.result
                  ? ('students.outcomes.' + r.year.result!.result | transloco)
                  : '—'
              }}
            }
            @case ('status') {
              @if (r.year.result; as y) {
                <app-status-tag [status]="y.publishedAt ? 'Published' : y.status" />
              } @else if (!r.year.calculated.complete) {
                <span class="muted">{{ 'students.results.incompleteShort' | transloco }}</span>
              } @else {
                —
              }
            }
            @case ('actions') {
              <button matButton type="button" [appWaits]="rows.loading()" (click)="open(r)">
                {{ 'students.approval.open' | transloco }}
              </button>
            }
          }
        </ng-template>
        <app-empty-state
          empty
          [title]="
            (groupId() ? 'students.scores.noStudents' : 'students.approval.pick') | transloco
          "
        />
      </app-data-table>
    }
  `,
})
export class ResultsApproval {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly translations = translationChanges();
  protected readonly branch = this.context.activeBranch;

  /** Query parameters: the year and the group of the list. */
  readonly year = input<string>();
  readonly group = input<string>();

  /** The archived ones too: the home page counts their results that are not approved. */
  protected readonly years = Loaded.now(() => this.api.allYears());
  /** The one in the address, when there is such a year. */
  protected readonly yearId = computed(() => {
    const years = this.years.value() ?? [];
    const first =
      years.find((y) => y.id === this.year()) ??
      years.find((y) => y.status === 'Active') ??
      years.find((y) => y.status !== 'Archived') ??
      years[0];
    return first?.id ?? '';
  });
  protected readonly yearText = computed(() => {
    this.translations();
    const code = this.language.code();
    return ({ nameAr, nameEn, status }: YearOption) => {
      const name = localName(code, nameAr, nameEn);
      return status === 'Archived'
        ? this.transloco.translate<string>('students.approval.archivedYear', { name: named(name) })
        : name;
    };
  });
  protected readonly groups = Loaded.following(() => {
    const [branchId, yearId] = [this.context.activeBranchId(), this.yearId()];
    return branchId && yearId ? this.api.groups(branchId, yearId) : null;
  });
  /** The one in the address, when the branch has such a group in that year. */
  protected readonly groupId = computed(
    () => this.groups.value()?.find((g) => g.id === this.group())?.id ?? '',
  );
  /** How many results wait, by group. Without an answer the groups stand without a number. */
  private readonly waiting = Loaded.now(() => this.api.yearResultsWaiting());
  protected readonly groupText = computed(() => {
    this.translations();
    const code = this.language.code();
    const counts = new Map(
      (this.waiting.value() ?? [])
        .filter(
          (w) => w.branchId === this.context.activeBranchId() && w.academicYearId === this.yearId(),
        )
        .map((w) => [w.groupId, w.count]),
    );
    return ({ id, nameAr, nameEn }: GroupOption) => {
      const name = localName(code, nameAr, nameEn);
      const n = counts.get(id);
      return n
        ? this.transloco.translate<string>('students.approval.groupWaiting', {
            name: named(name),
            n,
          })
        : name;
    };
  });
  protected readonly rows = Loaded.following(() => {
    const groupId = this.groupId();
    if (!this.context.activeBranchId() || !this.yearId() || !groupId) return null;
    // One request for the whole group (review fix: one per student before, and at most 100 students).
    return this.api.groupResults(groupId).pipe(
      map((list) =>
        list.map((r): Row => ({
          id: r.studentId,
          fullNameAr: r.fullNameAr,
          fullNameEn: r.fullNameEn,
          canOpenFile: r.canOpenFile,
          year: r.year,
        })),
      ),
    );
  });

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

  protected choose(year: string, group: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams: { year, group },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected num(v: number | null): string {
    return v === null ? '—' : String(Math.round(v * 100) / 100);
  }

  protected open({ id, year }: Row): void {
    // Not from the file, which who approves only in the branch where the year ended cannot open.
    const groupId = this.groupId();
    const readLatest = () =>
      this.api
        .groupResults(groupId)
        .pipe(map((rows) => rows.find((r) => r.studentId === id)?.year));
    this.dialog
      .open<YearResultDialog, YearResultDialogData>(YearResultDialog, {
        width: '44rem',
        maxWidth: 'calc(100vw - 32px)',
        data: { year, readLatest },
      })
      .afterClosed()
      .subscribe(() => {
        this.rows.reload();
        this.waiting.reload();
      });
  }
}
