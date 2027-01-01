import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiError, AuthService } from '@core';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  HasPermissionDirective,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  StatusBadge,
  translationChanges,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { NEVER, catchError } from 'rxjs';
import { OrganizationApi } from '../data-access/organization.api';
import { P } from '../data-access/permissions';

/**
 * The module's landing page. Organization-wide users see the overview (totals and every branch with its manager
 * and user count), with Branches as a title-bar action; branch-only users go straight to Branches, since the overview is
 * organization-wide only.
 */
@Component({
  selector: 'app-organization-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    PageHeader,
    TranslocoPipe,
    RouterLink,
    MatIcon,
    MatButton,
    HasPermissionDirective,
    DataTable,
    EmptyState,
    StatusBadge,
    LocalNamePipe,
    LoadFailed,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'organization.title' | transloco"
      [subtitle]="'organization.subtitle' | transloco"
    >
      <div actions>
        <a matButton="outlined" routerLink="branches" *appHasPermission="P.branchesView">
          <mat-icon svgIcon="account_tree" />
          {{ 'organization.branches.title' | transloco }}
        </a>
      </div>
    </app-page-header>

    @if (overview.value(); as o) {
      <section class="overview" [attr.aria-label]="'organization.overview.title' | transloco">
        <div class="totals">
          <div class="card total">
            <span class="kpi-icon" aria-hidden="true"><mat-icon svgIcon="account_tree" /></span>
            <span class="kpi-text">
              <span class="kpi-label">{{ 'organization.overview.branches' | transloco }}</span>
              <strong>{{ o.branchCount }}</strong>
            </span>
          </div>
          <div class="card total">
            <span class="kpi-icon ink" aria-hidden="true"><mat-icon svgIcon="check_circle" /></span>
            <span class="kpi-text">
              <span class="kpi-label">{{
                'organization.overview.activeBranches' | transloco
              }}</span>
              <strong>{{ o.activeBranchCount }}</strong>
            </span>
          </div>
          <div class="card total">
            <span class="kpi-icon gold" aria-hidden="true"><mat-icon svgIcon="group" /></span>
            <span class="kpi-text">
              <span class="kpi-label">{{ 'organization.overview.users' | transloco }}</span>
              <strong>{{ o.userCount }}</strong>
            </span>
          </div>
        </div>
        <app-data-table
          [name]="'organization.branches.title' | transloco"
          [columns]="columns()"
          [items]="o.branches"
          [totalCount]="o.branches.length"
          [page]="1"
          [pageSize]="o.branches.length || 10"
          [paginated]="false"
        >
          <ng-template #cell let-row let-column="column">
            @switch (column.field) {
              @case ('code') {
                <a [routerLink]="['branches', row.id]" dir="ltr">{{ row.code }}</a>
              }
              @case ('name') {
                <bdi>{{ row | localName }}</bdi>
              }
              @case ('city') {
                <bdi>{{ row.city }}</bdi>
              }
              @case ('manager') {
                <bdi>{{ (row | personName: 'manager') ?? '—' }}</bdi>
              }
              @case ('userCount') {
                {{ row.userCount }}
              }
              @default {
                <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
              }
            }
          </ng-template>
          <app-empty-state empty [title]="'organization.overview.empty' | transloco" />
        </app-data-table>
      </section>
    } @else if (overview.failed()) {
      <app-load-failed (retry)="overview.reload()" />
    } @else if (mayView) {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .totals .card {
      margin: 0;
    }
    .totals {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 16px;
      margin-block-end: 16px;
    }
    .total {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .kpi-icon {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 52px;
      block-size: 52px;
      border-radius: var(--radius-md);
      background: var(--color-primary);
      color: #fff;
    }
    .kpi-icon.ink {
      background: var(--color-primary-ink);
    }
    .kpi-icon.gold {
      background: var(--color-gold);
      color: var(--color-primary-ink);
    }
    .kpi-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .kpi-label {
      color: var(--color-text-secondary);
    }
    .total strong {
      font-size: 30px;
      line-height: 1.1;
      color: var(--color-primary-ink);
    }
  `,
})
export class OrganizationHome {
  private readonly api = inject(OrganizationApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly P = P;

  protected readonly mayView = this.auth.hasPermission(P.branchesView);
  protected readonly overview = new Loaded(() =>
    this.api.overview().pipe(
      catchError((error: ApiError) => {
        if (error.code !== 'organization.overview.organization_wide_only') throw error;
        void this.router.navigate(['/organization/branches'], { replaceUrl: true });
        return NEVER;
      }),
    ),
  );

  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'code', header: t('organization.fields.code'), width: '8rem' },
      { field: 'name', header: t('organization.fields.name') },
      { field: 'city', header: t('organization.fields.city') },
      { field: 'manager', header: t('organization.fields.manager') },
      {
        field: 'userCount',
        header: t('organization.overview.users'),
        width: '8rem',
        numeric: true,
      },
      { field: 'status', header: t('organization.fields.status'), width: '8rem' },
    ];
  });

  constructor() {
    if (this.mayView) this.overview.reload();
  }
}
