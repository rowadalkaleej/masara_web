import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  OnInit,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import {
  AppDatePipe,
  ConfirmService,
  LevelBadge,
  ListSelect,
  LoadFailed,
  Tag,
  Skeleton,
  focusAfterRemoval,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { AssignmentItem, UserAccess, WaitingAppointment } from '../data-access/models';
import { P } from '../data-access/permissions';
import { AssignmentOptions, canRemoveAssignment } from '../ui/assignment-options';
import { inlineErrorKey } from '../ui/errors';
import { LocalNamePipe, localName } from '../ui/local-name';
import { showNotFoundOn404 } from '../ui/not-found';
import { PersonNamePipe } from '../ui/person-name';

/**
 * A user's access grouped Platform (the whole organization) and each branch (BR-IAM-005), as in the Sara example: two
 * branches, a different role in each. Add a role in a scope, or remove one, with the server checking that
 * the administrator may grant it (BR-014). Supervisors are appointed and removed only by holders of
 * `identity.supervisors.appoint`, and an appointment waits in its branch until a Branch Manager approves it.
 */
@Component({
  selector: 'app-user-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssignmentOptions],
  imports: [
    FormsModule,
    NgTemplateOutlet,
    TranslocoPipe,
    LevelBadge,
    LocalNamePipe,
    MatButton,
    MatIconButton,
    MatIcon,
    ListSelect,
    AppDatePipe,
    LoadFailed,
    PersonNamePipe,
    Tag,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }

    @if (canAssign()) {
      <div class="card">
        <h2 class="card-title" tabindex="-1" data-after-removal="title">
          {{ 'identity.access.add' | transloco }}
        </h2>
        <div class="add">
          <app-list-select
            [(ngModel)]="roleId"
            [list]="options.roles"
            [textOf]="options.roleText"
            [label]="'identity.users.role' | transloco"
          />
          @if (needsBranch()) {
            <app-list-select
              [(ngModel)]="branchId"
              [list]="options.branches"
              [label]="'identity.users.branch' | transloco"
            />
          }
          <button
            matButton="filled"
            type="button"
            [appWaits]="busy()"
            [notNow]="toChoose()"
            (click)="add()"
          >
            {{ 'identity.access.assign' | transloco }}
          </button>
        </div>
      </div>
    }

    @if (access(); as a) {
      <div class="card">
        <h2 class="card-title"><app-level-badge level="platform" /></h2>
        <ng-container *ngTemplateOutlet="list; context: { $implicit: a.platform }" />
      </div>
      @for (branch of branches(); track branch.branchId) {
        <div class="card">
          <h2 class="card-title">
            <app-level-badge level="branch" />
            <span class="branch"
              ><bdi>{{ branch | localName }}</bdi></span
            >
            @if (!branch.isActive) {
              <span class="muted">({{ 'status.inactive' | transloco }})</span>
            }
          </h2>
          @if (branch.assignments.length || !branch.waiting) {
            <ng-container *ngTemplateOutlet="list; context: { $implicit: branch.assignments }" />
          }
          @if (branch.waiting; as w) {
            <div class="waiting">
              <span>{{ 'identity.access.supervisor' | transloco }}</span>
              <app-tag tone="waiting">{{ 'identity.access.waits' | transloco }}</app-tag>
              <span class="muted">
                {{ 'identity.access.appointedBy' | transloco }}
                <bdi>{{ w.appointedBy | personName }}</bdi> ·
                <bdi>{{ w.appointedAt | appDate }}</bdi>
              </span>
              @if (canAppoint()) {
                <button
                  matButton
                  type="button"
                  data-removes
                  [appWaits]="busy()"
                  (click)="withdraw(w)"
                >
                  {{ 'identity.access.withdraw' | transloco }}
                </button>
              }
              @if (!w.userIsActive) {
                <p class="why">{{ 'identity.access.userInactive' | transloco }}</p>
              }
              @if (branch.isActive && !w.branchHasManager) {
                <p class="why">{{ 'identity.access.noManager' | transloco }}</p>
              }
            </div>
          }
        </div>
      }
    } @else if (!failed()) {
      <app-skeleton kind="list" />
    }
    @if (failed()) {
      <app-load-failed (retry)="reload()" />
    }

    <ng-template #list let-items>
      @if (items.length === 0) {
        <p class="muted none">{{ 'identity.access.none' | transloco }}</p>
      } @else {
        <ul class="assignments">
          @for (item of items; track item.id) {
            <li>
              <span
                ><bdi>{{ roleName(item) }}</bdi></span
              >
              @if (!item.roleIsActive) {
                <span class="muted">({{ 'identity.access.roleInactive' | transloco }})</span>
              }
              @if (canRemove(item)) {
                <button
                  matIconButton
                  type="button"
                  data-removes
                  [appWaits]="busy()"
                  (click)="remove(item)"
                  [attr.aria-label]="
                    ('identity.access.remove' | transloco) + ' · ' + roleName(item)
                  "
                >
                  <mat-icon svgIcon="close" />
                </button>
              }
            </li>
          }
        </ul>
      }
    </ng-template>
  `,
  styles: `
    .add {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      align-items: center;
    }
    .add app-list-select {
      inline-size: 16rem;
    }
    .card-title {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .assignments {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .assignments li {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding-inline-start: 10px;
      border: 1px solid var(--color-border);
      border-radius: 999px;
      background: var(--color-surface-muted);
    }
    .none {
      margin: 0;
    }
    .waiting {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .assignments + .waiting {
      margin-block-start: 12px;
    }
    .why {
      flex-basis: 100%;
      margin: 0;
    }
  `,
})
export class UserAccessTab implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly options = inject(AssignmentOptions);

  readonly userId = input.required<string>();

  protected readonly canAssign = computed(() =>
    this.auth.hasPermissionAny([P.accessAssign, P.supervisorsAppoint]),
  );
  protected readonly canAppoint = computed(() => this.auth.hasPermission(P.supervisorsAppoint));
  protected readonly access = signal<UserAccess | null>(null);
  protected readonly failed = signal(false);
  /** Those where the user holds a role, and those where nothing but an appointment waits. */
  protected readonly branches = computed(() => {
    const { branches = [], waitingAppointments = [] } = this.access() ?? {};
    const held = branches.map((b) => ({
      ...b,
      waiting: waitingAppointments.find((w) => w.branch.id === b.branchId),
    }));
    const only = waitingAppointments
      .filter((w) => !branches.some((b) => b.branchId === w.branch.id))
      .map((w) => ({ ...w.branch, branchId: w.branch.id, assignments: [], waiting: w }));
    return [...held, ...only].sort((a, b) => a.code.localeCompare(b.code));
  });
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected roleId: string | null = null;
  protected branchId: string | null = null;

  protected readonly needsBranch = () => this.options.role(this.roleId)?.level === 'branch';
  /** What is still to be chosen before a role can be given. */
  protected readonly toChoose = () => {
    if (!this.roleId) return 'identity.access.chooseRole';
    return this.needsBranch() && !this.branchId && 'identity.access.chooseBranch';
  };
  private readonly language = inject(LanguageService);

  constructor() {
    focusAfterRemoval(() => this.access());
  }

  ngOnInit(): void {
    this.options.load();
    this.branchId = this.options.defaultBranchId();
    this.reload();
  }

  protected canRemove(item: AssignmentItem): boolean {
    return canRemoveAssignment(item, (p) => this.auth.hasPermission(p));
  }

  protected roleName(item: AssignmentItem): string {
    return localName(this.language.code(), item.roleNameAr, item.roleNameEn);
  }

  protected add(): void {
    if (!this.roleId) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api
      .assignRole(this.userId(), this.roleId, this.needsBranch() ? this.branchId : null)
      .subscribe({
        next: ({ isWaiting }) => {
          this.busy.set(false);
          this.roleId = null;
          this.notifications.success(
            isWaiting ? 'identity.access.appointed' : 'identity.access.assigned',
          );
          this.reload();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.error.set(inlineErrorKey(error));
        },
      });
  }

  protected async remove(item: AssignmentItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'identity.access.remove',
      messageKey: 'identity.access.removeConfirm',
      params: { role: this.roleName(item) },
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.unassignRole(this.userId(), item.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.reload();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(inlineErrorKey(error));
      },
    });
  }

  protected async withdraw({ id, branch }: WaitingAppointment): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'identity.access.withdraw',
      messageKey: 'identity.access.withdrawConfirm',
      params: { branch: localName(this.language.code(), branch.nameAr, branch.nameEn) },
      acceptKey: 'identity.access.withdraw',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.withdrawAppointment(this.userId(), id).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('identity.access.withdrawn');
        this.reload();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(inlineErrorKey(error));
        // Decided or withdrawn meanwhile: what stands here is out of date.
        if (error.status === 404) this.reload();
      },
    });
  }

  protected reload(): void {
    this.failed.set(false);
    this.api.userAccess(this.userId()).subscribe({
      next: (access) => this.access.set(access),
      error: (error: ApiError) => {
        this.failed.set(error.status !== 404);
        // Only when the page opens: after a change it stays, whatever the caller can still reach.
        if (!this.access()) {
          showNotFoundOn404(this.router, error);
        }
      },
    });
  }
}
