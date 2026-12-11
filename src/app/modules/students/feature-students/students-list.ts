import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService, BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { catchError, combineLatest, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import {
  Page,
  STUDENT_STATUSES,
  StudentListItem,
  StudentStatus,
  YearOption,
} from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from '../ui/status-tag';
import { LocalPairPipe, StudentNamePipe } from '../ui/student-ui';

const EMPTY: Page<StudentListItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/**
 * Students of the active branch: search by name, number or ID; filters year, grade, group and status. A teacher who
 * holds only `view_assigned` sees the students of their own groups.
 */
@Component({
  selector: 'app-students-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LocalNamePipe,
    StudentNamePipe,
    LocalPairPipe,
    StatusTag,
    DefinitionPicker,
    MatButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'students.list.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('students.noBranch' | transloco)"
    >
      <div actions>
        @if (canManage() && branch()) {
          <a matButton="filled" routerLink="new">
            <mat-icon svgIcon="person_add" /> {{ 'students.register.title' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    @if (assignedOnly()) {
      <p class="muted">{{ 'students.list.assignedOnly' | transloco }}</p>
    }
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'students.list.search' | transloco"
        />
      </mat-form-field>
      @if (!assignedOnly()) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'students.fields.status' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="status()"
              (ngModelChange)="status.set($event)"
              [aria-label]="'students.fields.status' | transloco"
              [placeholder]="'students.fields.status' | transloco"
            >
              <mat-option [value]="null">{{ 'students.list.allStatuses' | transloco }}</mat-option>
              @for (s of statuses; track s) {
                <mat-option [value]="s">{{ 'students.statuses.' + s | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'students.fields.year' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="yearId()"
              (ngModelChange)="yearId.set($event)"
              [aria-label]="'students.fields.year' | transloco"
              [placeholder]="'students.fields.year' | transloco"
            >
              <mat-option [value]="null">{{ 'students.list.anyYear' | transloco }}</mat-option>
              @for (y of years(); track y.id) {
                <mat-option [value]="y.id">{{ y | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'students.fields.grade' | transloco
          }}</span>
          <app-definition-picker
            type="education.grade"
            inputId="filter-grade"
            [label]="'students.fields.grade' | transloco"
            [ngModel]="gradeId()"
            (ngModelChange)="gradeId.set($event)"
          />
        </div>
      }
    </div>
    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="loading()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('name') {
            <a [routerLink]="row.id">{{ row | studentName }}</a>
          }
          @case ('studentNumber') {
            <span dir="ltr" class="mono">{{ row.studentNumber }}</span>
          }
          @case ('grade') {
            {{ row | localPair: 'grade' }}
          }
          @case ('group') {
            {{ row | localPair: 'group' }}
          }
          @case ('status') {
            <app-status-tag [status]="row.status" />
          }
          @default {
            {{ row[column.field] }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'students.list.empty' | transloco" />
    </app-data-table>
  `,
})
export class StudentsList {
  private readonly api = inject(StudentsApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);

  protected readonly branch = this.context.activeBranch;
  protected readonly statuses = STUDENT_STATUSES;
  // The home page's student search opens this list with `?search=`.
  protected readonly search = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.get('search') ?? '',
  );
  protected readonly status = signal<StudentStatus | null>(null);
  protected readonly yearId = signal<string | null>(null);
  protected readonly gradeId = signal<string | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(SP.studentsManage));
  protected readonly assignedOnly = computed(
    () =>
      !this.auth.hasPermission(SP.studentsView) && this.auth.hasPermission(SP.studentsViewAssigned),
  );
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as YearOption[]))),
    { initialValue: [] as YearOption[] },
  );

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'studentNumber', header: t('students.fields.studentNumber'), width: '10rem' },
      { field: 'name', header: t('students.fields.name') },
      { field: 'grade', header: t('students.fields.grade') },
      { field: 'group', header: t('students.fields.group') },
      { field: 'status', header: t('students.fields.status'), width: '8rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.search),
      toObservable(this.status),
      toObservable(this.yearId),
      toObservable(this.gradeId),
      toObservable(this.paging),
    ]).pipe(
      debounceTime(250),
      switchMap(([branchId, search, status, academicYearId, gradeId, paging]) => {
        if (!branchId) return of(EMPTY);
        this.loading.set(true);
        const query = { branchId, search: search.trim(), ...paging };
        const request = this.assignedOnly()
          ? this.api.assigned(query)
          : this.api.students({ ...query, status, academicYearId, gradeId });
        return request.pipe(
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
}
