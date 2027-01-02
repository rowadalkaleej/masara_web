import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  ListSelect,
  Loaded,
  HasPermissionDirective,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  StatusBadge,
  translationChanges,
  MenuFocusDirective,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { BranchListItem, BranchListQuery } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { P } from '../data-access/permissions';
import { BranchStatusService } from '../ui/branch-status.service';
import { ORGANIZATION_ABOVE } from '../ui/pages-above';

/** Branches (BR-ORG-002): the ones the user may see, with search, city and status filters on the server. */
@Component({
  selector: 'app-branches-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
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
    MenuFocusDirective,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    ListSelect,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'organization.branches.title' | transloco"
      [subtitle]="'organization.branches.subtitle' | transloco"
      [above]="above"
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
        <app-list-select
          [ngModel]="city()"
          (ngModelChange)="setFilter(city, $event)"
          [list]="cities"
          [idOf]="itself"
          [textOf]="itself"
          [label]="'organization.fields.city' | transloco"
          [allText]="'organization.branches.allCities' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'organization.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="setFilter(status, $event)"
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
      [name]="'organization.branches.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [sort]="paging().sort"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <a [routerLink]="row.id" dir="ltr">{{ row.code }}</a>
          }
          @case ('name') {
            <bdi>{{ row | localName }}</bdi>
          }
          @case ('managerName') {
            <bdi>{{ (row | personName: 'manager') ?? '—' }}</bdi>
          }
          @case ('status') {
            <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
          }
          @case ('actions') {
            @if (canManage()) {
              <button
                matIconButton
                type="button"
                #rowMenu="matMenuTrigger"
                [matMenuTriggerFor]="menu"
                [attr.aria-label]="('common.actions' | transloco) + ' · ' + (row | localName)"
              >
                <mat-icon svgIcon="more_vert" />
              </button>
              <!-- Closed first, so that the focus comes back to its button after the question. -->
              <mat-menu #menu="matMenu" xPosition="before">
                <button mat-menu-item type="button" (click)="rowMenu.closeMenu(); toggle(row)">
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
            <bdi>{{ row[column.field] }}</bdi>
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
  protected readonly above = [ORGANIZATION_ABOVE];

  protected readonly P = P;

  protected readonly search = signal('');
  protected readonly city = signal<string | null>(null);
  protected readonly status = signal<'active' | 'inactive' | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20, sort: 'code' });

  protected readonly cities = Loaded.now(() => this.api.cities());
  /** A city is its own id and its own name. */
  protected readonly itself = (city: string) => city;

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

  protected readonly list = Loaded.paged(() => this.api.branches(this.query()));

  protected setFilter<T>(target: { set(value: T): void }, value: T): void {
    target.set(value);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected async toggle(row: BranchListItem): Promise<void> {
    if (await this.status$.toggle(row)) {
      this.list.reload();
    }
  }
}
