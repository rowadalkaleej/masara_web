import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  OnInit,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin, map } from 'rxjs';
import { ApiError, AuthService, NotificationService } from '@core';
import {
  AuditEntry,
  AuditReferences,
  ConfirmService,
  HasPermissionDirective,
  LevelBadge,
  PageHeader,
  StatusBadge,
  namesOfList,
  Skeleton,
  LoadFailed,
  WaitsDirective,
} from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { PermissionModule, RoleDetails } from '../data-access/models';
import { P } from '../data-access/permissions';
import { AuditTable } from '../ui/audit-table';
import { inlineErrorKey } from '../ui/errors';
import { showNotFoundOn404 } from '../ui/not-found';
import { LocalNamePipe } from '../ui/local-name';
import { PermissionMatrix } from '../ui/permission-matrix';

/**
 * A role: its details and actions, the Role Permissions matrix (saved as the full set with `If-Match`; an
 * unchanged set saves nothing) and its history. Leaving with unsaved ticks asks first.
 */
@Component({
  selector: 'app-role-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    LevelBadge,
    StatusBadge,
    HasPermissionDirective,
    LocalNamePipe,
    PermissionMatrix,
    AuditTable,
    MatButton,
    MatIcon,
    MatTabGroup,
    MatTab,
    Skeleton,
    LoadFailed,
    WaitsDirective,
  ],
  template: `
    @if (role(); as r) {
      <app-page-header
        [title]="r | localName"
        [subtitle]="r.description ?? ''"
        [above]="[{ labelKey: 'nav.roles', link: '/identity/roles' }]"
      >
        <div actions *appHasPermission="P.rolesManage">
          @if (r.isEditable) {
            <a matButton="outlined" routerLink="edit">
              <mat-icon svgIcon="edit" />
              {{ 'identity.roles.edit' | transloco }}
            </a>
          }
          @if (!r.isSystem) {
            <button matButton="outlined" type="button" (click)="toggleActive(r)">
              {{
                (r.isActive ? 'identity.roles.deactivate' : 'identity.roles.activate') | transloco
              }}
            </button>
          }
        </div>
      </app-page-header>

      <div class="card meta">
        <app-level-badge [level]="r.level" />
        <app-status-badge [status]="r.isActive ? 'active' : 'inactive'" />
        <span class="muted">{{
          'identity.roles.userCount' | transloco: { count: r.userCount }
        }}</span>
        @if (r.isSystem) {
          <span class="muted">{{ 'identity.roles.systemNote' | transloco }}</span>
        }
      </div>

      <mat-tab-group>
        <mat-tab [label]="'identity.roles.permissions' | transloco">
          <div class="card">
            @if (error(); as e) {
              <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
            }
            <app-permission-matrix
              [catalog]="catalog()"
              [level]="r.level"
              [selected]="selected()"
              [editable]="canEdit()"
              [editorPermissions]="auth.permissions()"
              (selectedChange)="selected.set($event)"
            />
            @if (canEdit()) {
              <div class="form-actions">
                <span class="muted dirty">
                  @if (dirty()) {
                    {{ 'identity.roles.unsaved' | transloco }}
                  }
                </span>
                <button
                  matButton
                  type="button"
                  [notNow]="!dirty() && 'identity.roles.nothingToDiscard'"
                  [appWaits]="saving()"
                  (click)="reset()"
                >
                  {{ 'identity.roles.discard' | transloco }}
                </button>
                <button
                  matButton="filled"
                  type="button"
                  [notNow]="!dirty() && 'common.nothingToSave'"
                  [appWaits]="saving()"
                  (click)="save(r)"
                >
                  {{ 'common.save' | transloco }}
                </button>
              </div>
            }
          </div>
        </mat-tab>
        <mat-tab [label]="'audit.history' | transloco">
          <app-audit-table [load]="history" [references]="references" [describe]="describe" />
        </mat-tab>
      </mat-tab-group>
    } @else if (failed()) {
      <app-page-header
        [title]="'nav.roles' | transloco"
        [above]="[{ labelKey: 'nav.roles', link: '/identity/roles' }]"
      />
      <app-load-failed (retry)="load()" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .meta {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-block-end: 12px;
    }
    .dirty {
      margin-inline-end: auto;
      align-self: center;
    }
  `,
})
export class RoleDetailsPage implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly auth = inject(AuthService);

  readonly roleId = input.required<string>();

  protected readonly P = P;
  protected readonly role = signal<RoleDetails | null>(null);
  protected readonly catalog = signal<PermissionModule[]>([]);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The role could not be read. */
  protected readonly failed = signal(false);

  protected readonly canEdit = computed(
    () => (this.role()?.isEditable ?? false) && this.auth.hasPermission(P.rolesManage),
  );
  protected readonly dirty = computed(() => {
    const saved = this.role()?.permissions ?? [];
    const current = this.selected();
    return saved.length !== current.size || saved.some((code) => !current.has(code));
  });

  protected readonly history = (page: number, pageSize: number) =>
    this.api.roleHistory(this.roleId(), page, pageSize);
  protected readonly references: AuditReferences = {
    PermissionCode: namesOfList(() =>
      this.api
        .permissionCatalog()
        .pipe(
          map((modules) =>
            modules
              .flatMap((m) => m.groups.flatMap((g) => g.permissions))
              .map(({ code, labelKey }) => ({ id: code, labelKey })),
          ),
        ),
    ),
  };
  /** The role itself is the page. */
  protected readonly describe = (_: AuditEntry, column: string) =>
    column === 'RoleId' ? [] : null;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    forkJoin([this.api.role(this.roleId()), this.api.permissionCatalog()]).subscribe({
      next: ([role, catalog]) => {
        this.catalog.set(catalog);
        this.apply(role);
      },
      error: (error: ApiError) => {
        this.failed.set(true);
        showNotFoundOn404(this.router, error);
      },
    });
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.canEdit() && this.dirty();
  }

  protected reset(): void {
    this.selected.set(new Set(this.role()?.permissions ?? []));
  }

  protected save(role: RoleDetails): void {
    if (!this.dirty()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.replacePermissions(role.id, [...this.selected()].sort(), role.version).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.apply(updated);
        this.notifications.success('identity.roles.permissionsSaved');
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.error.set(inlineErrorKey(error));
      },
    });
  }

  protected async toggleActive(role: RoleDetails): Promise<void> {
    const activating = !role.isActive;
    const ok = await this.confirm.ask({
      titleKey: activating ? 'identity.roles.activate' : 'identity.roles.deactivate',
      acceptKey: activating ? 'identity.roles.activate' : 'identity.roles.deactivate',
      messageKey: activating
        ? 'identity.roles.activateConfirm'
        : 'identity.roles.deactivateConfirm',
      danger: !activating,
    });
    if (!ok) {
      return;
    }
    this.api.setRoleActive(role.id, activating).subscribe({
      next: () => this.api.role(role.id).subscribe((r) => this.apply(r)),
      error: (error: ApiError) => {
        const key = inlineErrorKey(error);
        if (key) {
          this.notifications.error(key);
        }
      },
    });
  }

  private apply(role: RoleDetails): void {
    this.role.set(role);
    this.selected.set(new Set(role.permissions));
  }
}
