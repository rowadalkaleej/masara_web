import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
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
import { CategoryItem, DiagnosisListItem, Page } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DxPairPipe, DxStatusTag } from '../ui/diagnosis-ui';
import { categoryTree } from './categories';

const EMPTY: Page<DiagnosisListItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/** The diagnoses of the catalogue (DX2): search, category, status and review filters. */
@Component({
  selector: 'app-dx-diagnoses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LocalNamePipe,
    DxPairPipe,
    DxStatusTag,
    Tag,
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
      [title]="'diagnosis.diagnoses.title' | transloco"
      [subtitle]="'diagnosis.diagnoses.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" routerLink="new">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.diagnoses.add' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'diagnosis.diagnoses.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.category' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="categoryId()"
            (ngModelChange)="categoryId.set($event)"
            [aria-label]="'diagnosis.fields.category' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            @for (c of categories(); track c.id) {
              <mat-option [value]="c.id">{{ c | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="status.set($event)"
            [aria-label]="'diagnosis.fields.status' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            <mat-option value="Active">{{ 'diagnosis.statuses.Active' | transloco }}</mat-option>
            <mat-option value="Inactive">{{
              'diagnosis.statuses.Inactive' | transloco
            }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.review' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="review()"
            (ngModelChange)="review.set($event)"
            [aria-label]="'diagnosis.fields.review' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            <mat-option value="Reviewed">{{ 'diagnosis.common.reviewed' | transloco }}</mat-option>
            <mat-option value="NotReviewed">{{
              'diagnosis.common.notReviewed' | transloco
            }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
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
          @case ('code') {
            <span dir="ltr" class="mono">{{ row.code }}</span>
          }
          @case ('name') {
            <a [routerLink]="row.id">{{ row | localName }}</a>
            @if (!row.reviewedAt) {
              <app-tag tone="gold">{{ 'diagnosis.common.notReviewed' | transloco }}</app-tag>
            }
          }
          @case ('category') {
            {{ row | dxPair: 'category' }}
          }
          @case ('codes') {
            <span dir="ltr" class="mono">{{ codes(row) }}</span>
          }
          @case ('metricCount') {
            {{ row.metricCount }}
          }
          @case ('status') {
            <app-dx-status [status]="row.isActive ? 'Active' : 'Inactive'" />
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'diagnosis.diagnoses.empty' | transloco" />
    </app-data-table>
  `,
})
export class DiagnosesList {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly search = signal('');
  protected readonly categoryId = signal<string | null>(null);
  protected readonly status = signal<'Active' | 'Inactive' | null>(null);
  protected readonly review = signal<'Reviewed' | 'NotReviewed' | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));

  protected readonly categories = toSignal(
    this.api.categories(true).pipe(
      map((items) => categoryTree(items).map((r) => r.item)),
      catchError(() => of([] as CategoryItem[])),
    ),
    { initialValue: [] as CategoryItem[] },
  );

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'code', header: t('diagnosis.fields.code'), width: '8rem' },
      { field: 'name', header: t('diagnosis.fields.name') },
      { field: 'category', header: t('diagnosis.fields.category') },
      { field: 'codes', header: t('diagnosis.diagnoses.codes') },
      { field: 'metricCount', header: t('diagnosis.diagnoses.metricCount'), width: '8rem' },
      { field: 'status', header: t('diagnosis.fields.status'), width: '8rem' },
    ];
  });

  protected codes(row: DiagnosisListItem): string {
    return (
      row.codes
        .map((c) => `${c.system === 'Other' ? (c.systemOther ?? '') : c.system} ${c.code}`)
        .join(' · ') || '—'
    );
  }

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.search),
      toObservable(this.categoryId),
      toObservable(this.status),
      toObservable(this.review),
      toObservable(this.paging),
    ]).pipe(
      debounceTime(250),
      switchMap(([search, categoryId, status, review, paging]) => {
        this.loading.set(true);
        return this.api
          .diagnoses({ search: search.trim(), categoryId, status, review, ...paging })
          .pipe(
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
