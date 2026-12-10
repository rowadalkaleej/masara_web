import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  HasPermissionDirective,
  LevelBadge,
  PageHeader,
  PageQuery,
  StatusBadge,
  translationChanges,
} from '@shared';
import { IdentityApi, RoleListQuery } from '../data-access/identity.api';
import { AccessLevel, Page, RoleListItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import { LocalNamePipe } from '../ui/local-name';

/** Roles (BR-IAM-003): name in the UI language, level, users, status; search and filters on the server. */
@Component({
  selector: 'app-roles-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LevelBadge,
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
      [title]="'identity.roles.title' | transloco"
      [subtitle]="'identity.roles.subtitle' | transloco"
    >
      <div actions>
        <a matButton="filled" routerLink="new" *appHasPermission="P.rolesManage">
          <mat-icon svgIcon="add" />
          {{ 'identity.roles.create' | transloco }}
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
          [placeholder]="'identity.roles.searchPlaceholder' | transloco"
          [attr.aria-label]="'common.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'identity.roles.level' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="level()"
            (ngModelChange)="setFilter(level, $event)"
            [placeholder]="'identity.roles.level' | transloco"
            [attr.aria-label]="'identity.roles.level' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.common.allLevels' | transloco }}</mat-option>
            @for (l of levels; track l) {
              <mat-option [value]="l">{{ 'level.' + l | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'identity.common.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="setFilter(status, $event)"
            [placeholder]="'identity.common.status' | transloco"
            [attr.aria-label]="'identity.common.status' | transloco"
          >
            <mat-option [value]="null">{{ 'identity.common.allStatuses' | transloco }}</mat-option>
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
          @case ('name') {
            <a [routerLink]="row.id">{{ row | localName }}</a>
            @if (row.isSystem) {
              <span class="tag">{{ 'identity.roles.system' | transloco }}</span>
            }
          }
          @case ('level') {
            <app-level-badge [level]="row.level" />
          }
          @case ('status') {
            <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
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
    .tag {
      margin-inline-start: 8px;
      font-size: 12px;
      color: var(--color-text-muted);
      border: 1px solid var(--color-border);
      border-radius: 4px;
      padding-inline: 5px;
    }
  `,
})
export class RolesList {
  private readonly api = inject(IdentityApi);
  private readonly transloco = inject(TranslocoService);

  protected readonly P = P;
  protected readonly levels: AccessLevel[] = ['platform', 'branch'];

  protected readonly search = signal('');
  protected readonly level = signal<AccessLevel | null>(null);
  protected readonly status = signal<'active' | 'inactive' | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);

  private readonly translations = translationChanges();

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t('identity.roles.name') },
      { field: 'level', header: t('identity.roles.level'), width: '9rem' },
      { field: 'userCount', header: t('identity.roles.users'), width: '7rem', numeric: true },
      {
        field: 'permissionCount',
        header: t('identity.roles.permissions'),
        width: '8rem',
        numeric: true,
      },
      { field: 'status', header: t('identity.common.status'), width: '8rem' },
    ];
  });

  private readonly query = computed<RoleListQuery>(() => ({
    ...this.paging(),
    search: this.search().trim(),
    level: this.level(),
    status: this.status(),
  }));

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      debounceTime(250),
      switchMap((query) => {
        this.loading.set(true);
        return this.api.roles(query).pipe(
          catchError(() =>
            of<Page<RoleListItem>>({ items: [], page: 1, pageSize: query.pageSize, totalCount: 0 }),
          ),
          map((page) => {
            this.loading.set(false);
            return page;
          }),
        );
      }),
      startWith<Page<RoleListItem>>({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
    ),
    { requireSync: true },
  );

  protected setFilter<T>(target: { set(value: T): void }, value: T): void {
    target.set(value);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }
}
