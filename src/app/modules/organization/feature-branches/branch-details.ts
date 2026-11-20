import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
  OnInit,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import { ApiError, AuthService } from '@core';
import {
  AuditTable,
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
import { BranchDetails as Branch, BranchUser, Page } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { P } from '../data-access/permissions';
import { BranchStatusService } from '../ui/branch-status.service';
import { ManagerDialog } from '../ui/manager-dialog';

const USERS_VIEW = 'identity.users.view';
const AUDIT_VIEW = 'audit.view';

/**
 * One branch (BR-ORG-002): Profile (fields, logo, status, manager), Users (needs `identity.users.view`),
 * Settings (link to Configuration) and History (needs `audit.view`). A tab the user may not open is not
 * shown. A branch outside the user's scope answers 404 and shows an empty state with a link back.
 */
@Component({
  selector: 'app-branch-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    StatusBadge,
    EmptyState,
    DataTable,
    AuditTable,
    HasPermissionDirective,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatTabGroup,
    MatTab,
  ],
  template: `
    @if (notFound()) {
      <app-empty-state [title]="'organization.errors.organization.branches.not_found' | transloco">
        <a matButton="outlined" routerLink="/organization/branches">{{
          'organization.details.back' | transloco
        }}</a>
      </app-empty-state>
    } @else if (branch(); as b) {
      <app-page-header [title]="b | localName" [subtitle]="b.code + ' · ' + b.city">
        <div actions>
          <a matButton="outlined" routerLink="/organization/branches">{{
            'organization.details.back' | transloco
          }}</a>
          <a matButton="outlined" routerLink="edit" *appHasPermission="P.branchesUpdate">
            <mat-icon svgIcon="edit" />
            {{ 'organization.details.edit' | transloco }}
          </a>
          <button
            matButton="outlined"
            type="button"
            *appHasPermission="P.branchesManage"
            (click)="toggleStatus(b)"
          >
            {{
              (b.isActive ? 'organization.branches.deactivate' : 'organization.branches.activate')
                | transloco
            }}
          </button>
        </div>
      </app-page-header>

      <mat-tab-group class="tabs" animationDuration="0ms">
        <mat-tab [label]="'organization.details.profile' | transloco">
          <div class="card profile">
            @if (logoUrl(); as src) {
              <img class="logo" [src]="src" [alt]="'organization.logo.alt' | transloco" />
            }
            <dl>
              <dt>{{ 'organization.fields.code' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ b.code }}</span>
              </dd>
              <dt>{{ 'organization.fields.nameAr' | transloco }}</dt>
              <dd>
                <span dir="rtl">{{ b.nameAr }}</span>
              </dd>
              <dt>{{ 'organization.fields.nameEn' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ b.nameEn }}</span>
              </dd>
              <dt>{{ 'organization.fields.city' | transloco }}</dt>
              <dd>{{ b.city }}</dd>
              <dt>{{ 'organization.fields.email' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ b.email ?? '—' }}</span>
              </dd>
              <dt>{{ 'organization.fields.phone' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ b.phoneNumber ?? '—' }}</span>
              </dd>
              <dt>{{ 'organization.fields.address' | transloco }}</dt>
              <dd>{{ b.address ?? '—' }}</dd>
              <dt>{{ 'organization.fields.status' | transloco }}</dt>
              <dd>
                <app-status-badge [status]="b.isActive ? 'active' : 'inactive'" />
                @if (b.deactivatedAt) {
                  <span class="muted since" dir="ltr">{{
                    b.deactivatedAt | date: 'yyyy-MM-dd'
                  }}</span>
                }
              </dd>
              <dt>{{ 'organization.fields.manager' | transloco }}</dt>
              <dd class="manager">
                @if (b.manager; as m) {
                  <span>{{ m.fullName }}</span>
                  <span class="muted" dir="ltr">{{ m.email }}</span>
                  @if (!m.isActive) {
                    <app-status-badge status="inactive" />
                  }
                } @else {
                  <span class="muted">{{ 'organization.manager.none' | transloco }}</span>
                }
                <button
                  matButton
                  type="button"
                  class="change"
                  *appHasPermission="P.branchesManage"
                  (click)="changeManager(b)"
                >
                  {{ 'organization.manager.change' | transloco }}
                </button>
              </dd>
            </dl>
            @if (b.manager && !b.manager.hasManagerRole) {
              <div class="alert alert-warning" role="status">
                {{ 'organization.manager.noRole' | transloco: { name: b.manager.fullName } }}
                @if (canViewUsers()) {
                  <a [routerLink]="['/identity/users', b.manager.userId]">{{
                    'organization.manager.openAccess' | transloco
                  }}</a>
                }
              </div>
            }
          </div>
        </mat-tab>

        @if (canViewUsers()) {
          <mat-tab [label]="'organization.details.users' | transloco">
            <div class="tab-body">
              <app-data-table
                [columns]="userColumns()"
                [items]="users().items"
                [totalCount]="users().totalCount"
                [page]="usersPaging().page"
                [pageSize]="usersPaging().pageSize"
                (pageChange)="usersPaging.set($event)"
              >
                <ng-template #cell let-row let-column="column">
                  @switch (column.field) {
                    @case ('fullName') {
                      <a [routerLink]="['/identity/users', row.id]">{{ row.fullName }}</a>
                    }
                    @case ('email') {
                      <span dir="ltr">{{ row.email }}</span>
                    }
                    @case ('roles') {
                      @for (role of row.roles; track role.id; let last = $last) {
                        {{ role | localName }}{{ last ? '' : '، ' }}
                      }
                    }
                    @default {
                      <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
                    }
                  }
                </ng-template>
                <app-empty-state empty [title]="'organization.details.noUsers' | transloco" />
              </app-data-table>
            </div>
          </mat-tab>
        }

        <mat-tab [label]="'organization.details.settings' | transloco">
          <div class="card">
            <p>{{ 'organization.details.settingsNote' | transloco }}</p>
            <a matButton="outlined" [routerLink]="['/configuration/settings/branches', b.id]">{{
              'organization.details.openSettings' | transloco
            }}</a>
          </div>
        </mat-tab>

        @if (canViewHistory()) {
          <mat-tab [label]="'audit.history' | transloco">
            <div class="tab-body">
              <app-audit-table [load]="history" />
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    }
  `,
  styles: `
    .tabs .card,
    .tab-body {
      margin-block-start: 12px;
    }
    .profile {
      display: flex;
      gap: 24px;
      flex-wrap: wrap;
      align-items: flex-start;
    }
    .profile .alert {
      flex-basis: 100%;
      margin: 0;
    }
    .logo {
      width: 96px;
      height: 96px;
      object-fit: contain;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      background: var(--color-surface);
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 24px;
      margin: 0;
      flex: 1;
      min-width: 260px;
    }
    dt {
      color: var(--color-text-muted);
    }
    dd {
      margin: 0;
    }
    .manager {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
    }
    .since {
      margin-inline-start: 8px;
    }
  `,
})
export class BranchDetails implements OnInit {
  private readonly api = inject(OrganizationApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly status = inject(BranchStatusService);
  private readonly transloco = inject(TranslocoService);
  protected readonly P = P;

  /** From the route (`:branchId`). */
  readonly branchId = input.required<string>();

  protected readonly branch = signal<Branch | null>(null);
  protected readonly notFound = signal(false);
  protected readonly logoUrl = signal<string | null>(null);

  protected readonly canViewUsers = computed(() => this.auth.permissions().has(USERS_VIEW));
  protected readonly canViewHistory = computed(() => this.auth.permissions().has(AUDIT_VIEW));

  protected readonly usersPaging = signal<PageQuery>({ page: 1, pageSize: 10 });
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly userColumns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'fullName', header: t('organization.details.name') },
      { field: 'email', header: t('organization.fields.email') },
      { field: 'roles', header: t('organization.details.roles') },
      { field: 'status', header: t('organization.fields.status'), width: '8rem' },
    ];
  });

  protected readonly users = toSignal(
    combineLatest([toObservable(this.branchId), toObservable(this.usersPaging)]).pipe(
      switchMap(([id, paging]) =>
        this.canViewUsers()
          ? this.api.branchUsers(id, paging).pipe(catchError(() => of(emptyPage<BranchUser>())))
          : of(emptyPage<BranchUser>()),
      ),
    ),
    { initialValue: emptyPage<BranchUser>() },
  );

  protected readonly history = (page: number, pageSize: number) =>
    this.api.branchHistory(this.branchId(), page, pageSize);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.setLogoUrl(null));
  }

  ngOnInit(): void {
    this.load();
  }

  protected async toggleStatus(b: Branch): Promise<void> {
    const updated = await this.status.toggle(b);
    if (updated) {
      this.show(updated);
    }
  }

  protected changeManager(b: Branch): void {
    this.dialog
      .open(ManagerDialog, { data: b, width: '32rem', maxWidth: 'calc(100vw - 32px)' })
      .afterClosed()
      .subscribe((result: Branch | null | undefined) => {
        if (result) {
          this.show(result);
        } else if (result === null) {
          this.load();
        }
      });
  }

  private load(): void {
    this.api.branch(this.branchId()).subscribe({
      next: (b) => this.show(b),
      error: (error: ApiError) => this.notFound.set(error.status === 404),
    });
  }

  private show(b: Branch): void {
    const logoChanged = b.logoVersion !== this.branch()?.logoVersion;
    this.branch.set(b);
    if (!logoChanged) {
      return;
    }
    if (!b.logoVersion) {
      this.setLogoUrl(null);
      return;
    }
    this.api.branchLogo(b.id).subscribe({
      next: (blob) => this.setLogoUrl(URL.createObjectURL(blob)),
      error: () => this.setLogoUrl(null),
    });
  }

  private setLogoUrl(url: string | null): void {
    const previous = this.logoUrl();
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    this.logoUrl.set(url);
  }
}

function emptyPage<T>(): Page<T> {
  return { items: [], page: 1, pageSize: 10, totalCount: 0 };
}
