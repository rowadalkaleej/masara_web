import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { BranchContextService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Tag,
  translationChanges,
} from '@shared';
import { catchError, combineLatest, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import {
  CategoryItem,
  DiagnosedStudent,
  DiagnosisLookupItem,
  Page,
  RECORD_STATUSES,
  RecordStatus,
} from '../data-access/models';
import { DiagnosisApi, ReportQuery } from '../data-access/diagnosis.api';
import { DX_STYLES, DxPairPipe, DxStatusTag, downloadCsv } from '../ui/diagnosis-ui';

const EMPTY: Page<DiagnosedStudent> = { items: [], page: 1, pageSize: 20, totalCount: 0 };
/** Rows fetched for an export: the API's largest page. */
const EXPORT_PAGE = 100;

/** The branch's reports (A8, W8): students by diagnosis, and diagnoses due for re-evaluation; both export to CSV. */
@Component({
  selector: 'app-dx-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LocalNamePipe,
    AppDatePipe,
    Tag,
    DxPairPipe,
    DxStatusTag,
    MatTabGroup,
    MatTab,
    MatButton,
    MatIcon,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  templateUrl: './reports.html',
  styles: [DX_STYLES],
})
export class DiagnosisReports {
  private readonly api = inject(DiagnosisApi);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly translations = translationChanges();

  protected readonly branch = this.context.activeBranch;
  protected readonly statuses = RECORD_STATUSES;
  protected readonly categoryId = signal<string | null>(null);
  protected readonly diagnosisId = signal<string | null>(null);
  protected readonly status = signal<RecordStatus | null>('Confirmed');
  protected readonly primaryOnly = signal(false);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  protected readonly withinDays = signal(30);
  protected readonly exporting = signal(false);

  protected readonly categories = toSignal(
    this.api.categories(false).pipe(catchError(() => of([] as CategoryItem[]))),
    { initialValue: [] as CategoryItem[] },
  );
  protected readonly diagnoses = toSignal(
    this.api.lookup('', true).pipe(catchError(() => of([] as DiagnosisLookupItem[]))),
    { initialValue: [] as DiagnosisLookupItem[] },
  );
  protected readonly diagnosisOptions = computed(() => {
    const c = this.categoryId();
    return this.diagnoses().filter((d) => !c || d.categoryId === c);
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'studentNumber', header: t('diagnosis.reports.number'), width: '10rem' },
      { field: 'student', header: t('diagnosis.reports.student') },
      { field: 'diagnosis', header: t('diagnosis.reports.diagnosis') },
      { field: 'diagnosedOn', header: t('diagnosis.records.diagnosedOn'), width: '9rem' },
      { field: 'reevaluateOn', header: t('diagnosis.records.reevaluateOn'), width: '9rem' },
      { field: 'status', header: t('diagnosis.fields.status'), width: '8rem' },
    ];
  });

  private query(paging: PageQuery): ReportQuery {
    return {
      categoryId: this.categoryId(),
      diagnosisId: this.diagnosisId(),
      status: this.status(),
      primaryOnly: this.primaryOnly(),
      ...paging,
    };
  }

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.categoryId),
      toObservable(this.diagnosisId),
      toObservable(this.status),
      toObservable(this.primaryOnly),
      toObservable(this.paging),
    ]).pipe(
      debounceTime(150),
      switchMap(([branchId, , , , , paging]) => {
        if (!branchId) return of(EMPTY);
        this.loading.set(true);
        return this.api.reportStudents(branchId, this.query(paging)).pipe(
          catchError(() => of(EMPTY)),
          map((p) => {
            this.loading.set(false);
            return p;
          }),
        );
      }),
      startWith(EMPTY),
    ),
    { requireSync: true },
  );

  protected readonly due = toSignal(
    combineLatest([toObservable(this.context.activeBranchId), toObservable(this.withinDays)]).pipe(
      debounceTime(250),
      switchMap(([branchId, days]) =>
        branchId
          ? this.api
              .reevaluationDue(branchId, Math.min(Math.max(days || 30, 1), 365))
              .pipe(catchError(() => of([] as DiagnosedStudent[])))
          : of([] as DiagnosedStudent[]),
      ),
    ),
    { initialValue: [] as DiagnosedStudent[] },
  );

  private rows(items: DiagnosedStudent[]): (string | null)[][] {
    const ar = this.language.code() === 'ar';
    const t = (k: string) => this.transloco.translate(k);
    return items.map((r) => [
      r.studentNumber,
      ar ? r.studentNameAr : (r.studentNameEn ?? r.studentNameAr),
      ar ? r.diagnosisNameAr : r.diagnosisNameEn,
      t(`diagnosis.statuses.${r.status}`),
      r.isPrimary ? t('diagnosis.common.yes') : '',
      r.diagnosedOn,
      r.reevaluateOn,
      r.reportValidUntil,
    ]);
  }

  private header(): string[] {
    const t = (k: string) => this.transloco.translate(k);
    return [
      t('diagnosis.reports.number'),
      t('diagnosis.reports.student'),
      t('diagnosis.reports.diagnosis'),
      t('diagnosis.fields.status'),
      t('diagnosis.records.primary'),
      t('diagnosis.records.diagnosedOn'),
      t('diagnosis.records.reevaluateOn'),
      t('diagnosis.records.validUntil'),
    ];
  }

  /** Exports every page of the current filter (up to a few thousand rows) as CSV. */
  protected exportStudents(): void {
    const branchId = this.context.activeBranchId();
    if (!branchId) return;
    this.exporting.set(true);
    const all: DiagnosedStudent[] = [];
    const next = (page: number) =>
      this.api.reportStudents(branchId, this.query({ page, pageSize: EXPORT_PAGE })).subscribe({
        next: (p) => {
          all.push(...p.items);
          if (all.length < p.totalCount && p.items.length && page < 50) next(page + 1);
          else {
            this.exporting.set(false);
            downloadCsv('diagnosed-students.csv', this.header(), this.rows(all));
          }
        },
        error: () => this.exporting.set(false),
      });
    next(1);
  }

  protected exportDue(): void {
    downloadCsv('reevaluation-due.csv', this.header(), this.rows(this.due()));
  }
}
