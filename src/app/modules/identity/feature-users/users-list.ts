import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  ListSelect,
  Loaded,
  HasPermissionDirective,
  PageHeader,
  PageQuery,
  StatusBadge,
  translationChanges,
  AppDatePipe,
  TextLangDirective,
  joinNames,
  Sentence,
} from '@shared';
import { map } from 'rxjs';
import { IdentityApi, UserListQuery } from '../data-access/identity.api';
import { UserListItem } from '../data-access/models';
import { P } from '../data-access/permissions';

type StatusFilter = 'active' | 'inactive' | null;

/**
 * Users (BR-IAM-001): search by name or email, filter by status, role and branch. Filters live in the query
 * string, so a reload or a shared link keeps them. Deactivated users stay listed.
 */
@Component({
  selector: 'app-users-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    AppDatePipe,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    StatusBadge,
    HasPermissionDirective,
    MatButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    ListSelect,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'identity.users.title' | transloco"
      [subtitle]="'identity.users.subtitle' | transloco"
    >
      <div actions>
        <a matButton="filled" routerLink="new" *appHasPermission="P.usersCreate">
          <mat-icon svgIcon="person_add" />
          {{ 'identity.users.create' | transloco }}
        </a>
      </div>
    </app-page-header>

    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="filters().search"
          (ngModelChange)="update({ search: $event })"
          [placeholder]="'identity.users.searchPlaceholder' | transloco"
          [attr.aria-label]="'common.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'identity.common.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="filters().status"
            (ngModelChange)="update({ status: $event })"
            [aria-label]="'identity.common.status' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.common.allStatuses' | transloco }}</mat-option>
            <mat-option value="active">{{ 'status.active' | transloco }}</mat-option>
            <mat-option value="inactive">{{ 'status.inactive' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{ 'identity.users.role' | transloco }}</span>
        <app-list-select
          [ngModel]="filters().roleId"
          (ngModelChange)="update({ roleId: $event })"
          [list]="roles"
          [label]="'identity.users.role' | transloco"
          [allText]="'identity.users.allRoles' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'identity.users.branch' | transloco
        }}</span>
        <app-list-select
          [ngModel]="filters().branchId"
          (ngModelChange)="update({ branchId: $event })"
          [list]="branches"
          [label]="'identity.users.branch' | transloco"
          [allText]="'identity.users.allBranches' | transloco"
        />
      </div>
    </div>

    <app-data-table
      [name]="'identity.users.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="filters().page"
      [pageSize]="filters().pageSize"
      [sort]="filters().sort"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      (pageChange)="onPage($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('name') {
            @let name = lang() === 'en' && row.fullNameEn ? row.fullNameEn : row.fullName;
            <!-- The name goes along for the access-only page, which cannot ask the API for it. -->
            <a [routerLink]="row.id" [state]="{ name }"
              ><bdi>{{ name }}</bdi></a
            >
            <div class="muted small">
              <bdi dir="ltr">
                {{ row.email }}
                @if (row.employeeCode) {
                  · {{ row.employeeCode }}
                }
              </bdi>
            </div>
          }
          @case ('roles') {
            <app-sentence [names]="roleNames(row)" />
          }
          @case ('lastSignInAt') {
            <span dir="ltr">{{
              row.lastSignInAt ? (row.lastSignInAt | appDate: 'datetime') : '—'
            }}</span>
          }
          @case ('status') {
            <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
            @if (row.invitationPending) {
              <span class="pending">{{ 'identity.users.invitationPending' | transloco }}</span>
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
  styles: `
    .small {
      font-size: 12px;
      font-weight: 400;
    }
    .pending {
      display: block;
      margin-block-start: 4px;
      font-size: 12px;
      color: var(--color-warning);
    }
  `,
})
export class UsersList {
  private readonly api = inject(IdentityApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  // Query-string filters, bound by the router.
  readonly search = input<string>();
  readonly status = input<string>();
  readonly roleId = input<string>();
  readonly branchId = input<string>();
  readonly page = input<string>();
  readonly pageSize = input<string>();
  readonly sort = input<string>();

  protected readonly P = P;
  protected readonly roles = Loaded.now(() =>
    this.api.roles({ page: 1, pageSize: 100, status: 'active' }).pipe(map((page) => page.items)),
  );
  protected readonly branches = Loaded.now(() => this.api.branches());
  private readonly translations = translationChanges();

  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly filters = computed<
    Required<Pick<UserListQuery, 'page' | 'pageSize'>> & UserListQuery
  >(() => ({
    search: this.search() ?? '',
    status: (this.status() === 'active' || this.status() === 'inactive'
      ? this.status()
      : null) as StatusFilter,
    roleId: this.roleId() ?? null,
    branchId: this.branchId() ?? null,
    page: Math.max(1, Number(this.page()) || 1),
    pageSize: Number(this.pageSize()) || 20,
    sort: this.sort(),
  }));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t('identity.users.name'), sortable: true },
      { field: 'roles', header: t('identity.users.roles') },
      {
        field: 'lastSignInAt',
        header: t('identity.users.lastSignIn'),
        sortable: true,
        width: '10rem',
      },
      { field: 'status', header: t('identity.common.status'), width: '9rem' },
    ];
  });

  protected readonly list = Loaded.paged(() => {
    const query = this.filters();
    return this.api.users({ ...query, search: query.search?.trim() });
  });

  protected roleNames(row: UserListItem): string {
    const ar = this.lang() === 'ar';
    const names = new Set(row.roles.map((r) => (ar ? r.nameAr : r.nameEn)));
    return joinNames([...names], ar ? '، ' : ', ') || '—';
  }

  protected update(change: Partial<UserListQuery>): void {
    this.navigate({ ...change, page: 1 });
  }

  protected onPage(query: PageQuery): void {
    this.navigate({ page: query.page, pageSize: query.pageSize, sort: query.sort });
  }

  private navigate(change: Partial<UserListQuery>): void {
    const next = { ...this.filters(), ...change };
    void this.router.navigate([], {
      queryParams: {
        search: next.search || null,
        status: next.status || null,
        roleId: next.roleId || null,
        branchId: next.branchId || null,
        page: next.page > 1 ? next.page : null,
        pageSize: next.pageSize !== 20 ? next.pageSize : null,
        sort: next.sort || null,
      },
      replaceUrl: true,
    });
  }
}
