import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  HasPermissionDirective,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  StatusBadge,
  translationChanges,
} from '@shared';
import { BranchListItem, BranchListQuery, Page } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { P } from '../data-access/permissions';
import { BranchStatusService } from '../ui/branch-status.service';

/** Branches (BR-ORG-002): the ones the user may see, with search, city and status filters on the server. */
@Component({
  selector: 'app-branches-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    StatusBadge,
    HasPermissionDirective,
    LocalNamePipe,
    MatButton,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'organization.branches.title' | transloco"
      [subtitle]="'organization.branches.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.organization', link: '/organization' }]"
    >
      <div actions>
        <a matButton="filled" routerLink="new" *appHasPermission="P.branchesCreate">
          <mat-icon svgIcon="add" />
          {{ 'organization.branches.create' | transloco }}
        </a>
      </div>
    </app-page-header>

    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="setFilter(search, $event)"
          [placeholder]="'organization.branches.searchPlaceholder' | transloco"
          [attr.aria-label]="'common.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'organization.fields.city' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="city()"
            (ngModelChange)="setFilter(city, $event)"
            [placeholder]="'organization.fields.city' | transloco"
            [aria-label]="'organization.fields.city' | transloco"
          >
            <mat-option [value]="null">{{
              'organization.branches.allCities' | transloco
            }}</mat-option>
            @for (c of cities(); track c) {
              <mat-option [value]="c">{{ c }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'organization.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="setFilter(status, $event)"
            [placeholder]="'organization.fields.status' | transloco"
            [aria-label]="'organization.fields.status' | transloco"
          >
            <mat-option [value]="null">{{
              'organization.branches.allStatuses' | transloco
            }}</mat-option>
            <mat-option value="active">{{ 'status.active' | transloco }}</mat-option>
            <mat-option value="inactive">{{ 'status.inactive' | transloco }}</mat-option>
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
      [sort]="paging().sort"
      [loading]="loading()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <a [routerLink]="row.id" dir="ltr">{{ row.code }}</a>
          }
          @case ('name') {
            {{ row | localName }}
          }
          @case ('managerName') {
            {{ row.managerName ?? '—' }}
          }
          @case ('status') {
            <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
          }
          @case ('actions') {
            @if (canManage()) {
              <button
                matIconButton
                type="button"
                [matMenuTriggerFor]="menu"
                [attr.aria-label]="'common.actions' | transloco"
              >
                <mat-icon svgIcon="more_vert" />
              </button>
              <mat-menu #menu="matMenu" xPosition="before">
                <button mat-menu-item type="button" (click)="toggle(row)">
                  <mat-icon [svgIcon]="row.isActive ? 'block' : 'check_circle'" />
                  <span>{{
                    (row.isActive
                      ? 'organization.branches.deactivate'
                      : 'organization.branches.activate'
                    ) | transloco
                  }}</span>
                </button>
              </mat-menu>
            }
          }
          @default {
            {{ row[column.field] }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'table.empty' | transloco" />
    </app-data-table>
  `,
})
export class BranchesList {
  private readonly api = inject(OrganizationApi);
  private readonly transloco = inject(TranslocoService);
  private readonly status$ = inject(BranchStatusService);
  private readonly auth = inject(AuthService);

  protected readonly P = P;

  protected readonly search = signal('');
  protected readonly city = signal<string | null>(null);
  protected readonly status = signal<'active' | 'inactive' | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20, sort: 'code' });
  protected readonly loading = signal(false);
  private readonly reload = signal(0);

  protected readonly cities = toSignal(this.api.cities().pipe(catchError(() => of<string[]>([]))), {
    initialValue: [],
  });

  private readonly translations = translationChanges();

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly canManage = computed(() => this.auth.hasPermission(P.branchesManage));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'code', header: t('organization.fields.code'), width: '8rem', sortable: true },
      { field: 'name', header: t('organization.fields.name'), sortable: true },
      { field: 'city', header: t('organization.fields.city'), width: '10rem', sortable: true },
      { field: 'managerName', header: t('organization.fields.manager'), width: '12rem' },
      { field: 'status', header: t('organization.fields.status'), width: '8rem' },
      { field: 'actions', header: '', width: '4rem' },
    ];
  });

  private readonly query = computed<BranchListQuery>(() => {
    this.reload();
    const paging = this.paging();
    return {
      ...paging,
      // The name column sorts by the name the user reads.
      sort: this.lang() === 'ar' ? paging.sort?.replace(/^(-?)name$/, '$1nameAr') : paging.sort,
      search: this.search().trim(),
      city: this.city(),
      status: this.status(),
    };
  });

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      debounceTime(250),
      switchMap((query) => {
        this.loading.set(true);
        return this.api.branches(query).pipe(
          catchError(() =>
            of<Page<BranchListItem>>({
              items: [],
              page: 1,
              pageSize: query.pageSize,
              totalCount: 0,
            }),
          ),
          map((page) => {
            this.loading.set(false);
            return page;
          }),
        );
      }),
      startWith<Page<BranchListItem>>({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
    ),
    { requireSync: true },
  );

  protected setFilter<T>(target: { set(value: T): void }, value: T): void {
    target.set(value);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected async toggle(row: BranchListItem): Promise<void> {
    if (await this.status$.toggle(row)) {
      this.reload.update((n) => n + 1);
    }
  }
}
