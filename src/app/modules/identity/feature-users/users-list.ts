import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  OnInit,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, debounceTime, of, startWith, switchMap, tap } from 'rxjs';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  HasPermissionDirective,
  PageHeader,
  PageQuery,
  StatusBadge,
  translationChanges,
  AppDatePipe,
} from '@shared';
import { IdentityApi, UserListQuery } from '../data-access/identity.api';
import { BranchOption, Page, RoleListItem, UserListItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import { LocalNamePipe } from '../ui/local-name';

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
    LocalNamePipe,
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
            [placeholder]="'identity.common.status' | transloco"
            [attr.aria-label]="'identity.common.status' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.common.allStatuses' | transloco }}</mat-option>
            <mat-option value="active">{{ 'status.active' | transloco }}</mat-option>
            <mat-option value="inactive">{{ 'status.inactive' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{ 'identity.users.role' | transloco }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="filters().roleId"
            (ngModelChange)="update({ roleId: $event })"
            [placeholder]="'identity.users.role' | transloco"
            [attr.aria-label]="'identity.users.role' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.users.allRoles' | transloco }}</mat-option>
            @for (role of roles(); track role.id) {
              <mat-option [value]="role.id">{{ role | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'identity.users.branch' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="filters().branchId"
            (ngModelChange)="update({ branchId: $event })"
            [placeholder]="'identity.users.branch' | transloco"
            [attr.aria-label]="'identity.users.branch' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.users.allBranches' | transloco }}</mat-option>
            @for (branch of branches(); track branch.id) {
              <mat-option [value]="branch.id">{{ branch | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>

    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="filters().page"
      [pageSize]="filters().pageSize"
      [sort]="filters().sort"
      [loading]="loading()"
      (pageChange)="onPage($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('name') {
            @let name = lang() === 'en' && row.fullNameEn ? row.fullNameEn : row.fullName;
            <!-- The name goes along for the access-only page, which cannot ask the API for it. -->
            <a [routerLink]="row.id" [state]="{ name }">{{ name }}</a>
            <div class="muted small" dir="ltr">
              {{ row.email }}
              @if (row.employeeCode) {
                · {{ row.employeeCode }}
              }
            </div>
          }
          @case ('roles') {
            {{ roleNames(row) }}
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
            {{ row[column.field] }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'table.empty' | transloco" />
    </app-data-table>
  `,
  styles: `
    .small {
      font-size: 12px;
    }
    .pending {
      display: block;
      margin-block-start: 4px;
      font-size: 12px;
      color: var(--color-warning);
    }
  `,
})
export class UsersList implements OnInit {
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
  protected readonly loading = signal(false);
  protected readonly roles = signal<RoleListItem[]>([]);
  protected readonly branches = signal<BranchOption[]>([]);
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

  protected readonly result = toSignal(
    toObservable(this.filters).pipe(
      debounceTime(250),
      tap(() => this.loading.set(true)),
      switchMap((query) =>
        this.api.users({ ...query, search: query.search?.trim() }).pipe(
          catchError(() =>
            of<Page<UserListItem>>({
              items: [],
              page: 1,
              pageSize: query.pageSize,
              totalCount: 0,
            }),
          ),
        ),
      ),
      tap(() => this.loading.set(false)),
      startWith<Page<UserListItem>>({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
    ),
    { requireSync: true },
  );

  ngOnInit(): void {
    this.api
      .roles({ page: 1, pageSize: 100, status: 'active' })
      .subscribe((page) => this.roles.set(page.items));
    this.api
      .branches()
      .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });
  }

  protected roleNames(row: UserListItem): string {
    const ar = this.lang() === 'ar';
    return (
      [...new Set(row.roles.map((r) => (ar ? r.nameAr : r.nameEn)))].join(ar ? '، ' : ', ') || '—'
    );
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
