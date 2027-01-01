import { ChangeDetectionStrategy, Component, inject, input, signal, OnInit } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { Observable } from 'rxjs';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import {
  AuditEntry,
  AuditReferences,
  ConfirmService,
  FormField,
  HasPermissionDirective,
  PageHeader,
  StatusBadge,
  applyApiErrors,
  AppDatePipe,
  PersonProfileFields,
  personProfileForm,
  personProfileValue,
  resetPersonProfile,
  localPhone,
  namesOfBranches,
  namesByIds,
  namesOneByOne,
  Skeleton,
  LoadFailed,
  Loaded,
  focusAfterRemoval,
  WaitsDirective,
  MenuFocusDirective,
  TextLangDirective,
  personName,
} from '@shared';
import { Router } from '@angular/router';
import { IdentityApi } from '../data-access/identity.api';
import { SessionItem, UserDetails } from '../data-access/models';
import { P } from '../data-access/permissions';
import { AuditTable } from '../ui/audit-table';
import { inlineErrorKey } from '../ui/errors';
import { showNotFoundOn404 } from '../ui/not-found';
import { SecurityEvents } from '../ui/security-events';
import { SessionsTable } from '../ui/sessions-table';
import { UserAccessTab } from './user-access';

/**
 * User Details: status and actions in the header (activate or deactivate, reset password, resend the
 * invitation, end every session), then Profile, Access, Sessions and Activity tabs (BR-IAM-001, BR-007).
 */
@Component({
  selector: 'app-user-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    AppDatePipe,
    TranslocoPipe,
    PageHeader,
    StatusBadge,
    FormField,
    PersonProfileFields,
    HasPermissionDirective,
    AuditTable,
    SecurityEvents,
    SessionsTable,
    UserAccessTab,
    MatButton,
    MatIcon,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatTabGroup,
    MatTab,
    MatTabContent,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    Skeleton,
    LoadFailed,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (user(); as u) {
      <app-page-header
        [title]="nameOf(u)"
        [subtitle]="u.email"
        [above]="[{ labelKey: 'nav.users', link: '/identity/users' }]"
      >
        <div actions>
          @if (u.isActive) {
            <button
              *appHasPermission="P.usersActivate"
              matButton="filled"
              type="button"
              class="danger"
              data-removes
              data-after-removal="add"
              (click)="setActive(u, false)"
            >
              {{ 'identity.users.deactivate' | transloco }}
            </button>
          } @else {
            <button
              *appHasPermission="P.usersActivate"
              matButton="outlined"
              type="button"
              data-removes
              data-after-removal="add"
              (click)="setActive(u, true)"
            >
              {{ 'identity.users.activate' | transloco }}
            </button>
          }
          <button
            matButton="outlined"
            type="button"
            #moreMenu="matMenuTrigger"
            [matMenuTriggerFor]="more"
          >
            {{ 'common.actions' | transloco }}
            <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
          </button>
          <!-- Closed first, so that the focus comes back to its button after the question. -->
          <mat-menu #more="matMenu" xPosition="before">
            @if (u.invitationPending) {
              <button
                *appHasPermission="P.usersUpdate"
                mat-menu-item
                type="button"
                (click)="resendInvitation(u)"
              >
                {{ 'identity.users.resendInvitation' | transloco }}
              </button>
            }
            @if (u.isActive) {
              <button
                *appHasPermission="P.usersResetPassword"
                mat-menu-item
                type="button"
                (click)="moreMenu.closeMenu(); resetPassword(u, true)"
              >
                {{ 'identity.users.resetWithLink' | transloco }}
              </button>
              <button
                *appHasPermission="P.usersResetPassword"
                mat-menu-item
                type="button"
                (click)="moreMenu.closeMenu(); resetPassword(u, false)"
              >
                {{ 'identity.users.resetWithTemporary' | transloco }}
              </button>
            }
            <button
              *appHasPermission="P.sessionsManage"
              mat-menu-item
              type="button"
              (click)="moreMenu.closeMenu(); revokeAccess(u)"
            >
              {{ 'identity.users.revokeAccess' | transloco }}
            </button>
          </mat-menu>
        </div>
      </app-page-header>

      <div class="card meta">
        <app-status-badge [status]="u.isActive ? 'active' : 'inactive'" />
        @if (u.invitationPending) {
          <span class="pending">{{ 'identity.users.invitationPending' | transloco }}</span>
        }
        @if (u.mustChangePassword) {
          <span class="pending">{{ 'identity.users.mustChangePassword' | transloco }}</span>
        }
        @if (u.isLockedOut) {
          <span class="pending">{{ 'identity.users.lockedOut' | transloco }}</span>
        }
        <span class="muted">
          {{ 'identity.users.lastSignIn' | transloco }}:
          <span dir="ltr">{{ u.lastSignInAt ? (u.lastSignInAt | appDate: 'datetime') : '—' }}</span>
        </span>
      </div>

      @if (temporaryPassword(); as temp) {
        <div class="alert alert-warning" role="status">
          {{ 'identity.users.temporaryShownOnce' | transloco }} <code dir="ltr">{{ temp }}</code>
        </div>
      }
      @if (message(); as m) {
        <div class="alert alert-danger" role="alert">{{ m | transloco }}</div>
      }

      <mat-tab-group (selectedIndexChange)="onTab($event)">
        <mat-tab [label]="'identity.users.profile' | transloco">
          <form class="card tab" [formGroup]="form" (ngSubmit)="save(u)" novalidate>
            <div class="form-grid">
              <app-form-field
                [label]="'identity.users.fullName' | transloco"
                for="fullName"
                [required]="true"
                [control]="form.controls.fullName"
              >
                <mat-form-field
                  ><input matInput id="fullName" formControlName="fullName"
                /></mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'identity.users.email' | transloco"
                for="email"
                [required]="true"
                [control]="form.controls.email"
              >
                <mat-form-field
                  ><input matInput id="email" type="email" formControlName="email" dir="ltr"
                /></mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'identity.users.phone' | transloco"
                for="phoneNumber"
                [control]="form.controls.phoneNumber"
              >
                <mat-form-field
                  ><input matInput id="phoneNumber" formControlName="phoneNumber" dir="ltr"
                /></mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'identity.users.language' | transloco"
                for="preferredLanguage"
                [control]="form.controls.preferredLanguage"
              >
                <mat-form-field>
                  <mat-select
                    id="preferredLanguage"
                    aria-labelledby="preferredLanguage-label"
                    formControlName="preferredLanguage"
                  >
                    <mat-option value="ar">العربية</mat-option>
                    <mat-option value="en">English</mat-option>
                  </mat-select>
                </mat-form-field>
              </app-form-field>
            </div>
            <h2 class="card-title profile-title">{{ 'profile.title' | transloco }}</h2>
            <app-person-profile-fields [group]="form.controls.profile" />
            @if (auth.hasPermission(P.usersUpdate)) {
              <div class="form-actions">
                <button
                  matButton="filled"
                  type="submit"
                  [notNow]="form.pristine && 'common.nothingToSave'"
                  [appWaits]="saving()"
                >
                  {{ 'common.save' | transloco }}
                </button>
              </div>
            }
          </form>
        </mat-tab>
        <mat-tab [label]="'identity.users.access' | transloco">
          <ng-template matTabContent>
            <app-user-access [userId]="u.id" />
          </ng-template>
        </mat-tab>
        <mat-tab
          *appHasPermission="P.sessionsManage"
          [label]="'identity.users.sessions' | transloco"
        >
          <div class="card tab">
            <app-sessions-table
              [sessions]="sessions"
              [allowEndCurrent]="true"
              (end)="endSession(u, $event)"
            />
          </div>
        </mat-tab>
        <mat-tab [label]="'identity.users.activity' | transloco">
          <ng-template matTabContent>
            <div class="tab">
              @if (auth.hasPermission(P.securityEventsView)) {
                <h2 class="card-title">{{ 'identity.users.securityActivity' | transloco }}</h2>
                <app-security-events [userId]="u.id" [filters]="false" />
              }
              <h2 class="card-title history">{{ 'audit.history' | transloco }}</h2>
              <app-audit-table [load]="history" [references]="references" [describe]="describe" />
            </div>
          </ng-template>
        </mat-tab>
      </mat-tab-group>
    } @else if (failed()) {
      <app-page-header
        [title]="'nav.users' | transloco"
        [above]="[{ labelKey: 'nav.users', link: '/identity/users' }]"
      />
      <app-load-failed (retry)="load()" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .profile-title {
      margin-block: 24px 8px;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-block-end: 12px;
    }
    .pending {
      font-size: 12px;
      font-weight: 600;
      color: var(--color-warning);
    }
    .history {
      margin-block-start: 16px;
    }
    /* Filled red with white text: readable on the navy title bar (review fix W1). */
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class UserDetailsPage implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);

  readonly userId = input.required<string>();

  protected readonly P = P;
  protected readonly user = signal<UserDetails | null>(null);
  protected readonly sessions = new Loaded(() => this.api.userSessions(this.userId()));
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly temporaryPassword = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    fullName: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    phoneNumber: ['', Validators.maxLength(32)],
    preferredLanguage: ['ar'],
    profile: personProfileForm(),
  });

  /** The user could not be read. */
  protected readonly failed = signal(false);
  protected readonly history = (page: number, pageSize: number) =>
    this.api.userHistory(this.userId(), page, pageSize);
  private readonly listNames = namesByIds((ids) => this.api.listNames(ids));
  protected readonly references: AuditReferences = {
    RoleId: namesOneByOne((id) => this.api.role(id)),
    ScopeId: namesOfBranches(),
    NationalityId: this.listNames,
    EducationLevelId: this.listNames,
  };
  /** The user is the page. */
  protected readonly describe = (_: AuditEntry, column: string) =>
    column === 'UserId' ? [] : null;

  constructor() {
    focusAfterRemoval(this.user);
  }

  ngOnInit(): void {
    this.load();
  }

  protected onTab(index: number): void {
    if (index === 2 && this.auth.hasPermission(P.sessionsManage)) {
      this.sessions.reload();
    }
  }

  protected save(user: UserDetails): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.message.set(null);
    this.api
      .updateUser(
        user.id,
        {
          fullName: v.fullName.trim(),
          email: v.email.trim(),
          phoneNumber: v.phoneNumber.trim() || null,
          preferredLanguage: v.preferredLanguage,
          profile: personProfileValue(this.form.controls.profile),
        },
        user.version,
      )
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.apply(updated);
          this.notifications.success('identity.users.saved');
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          if (error.code === 'validation.failed') {
            applyApiErrors(this.form, error);
          } else {
            this.message.set(inlineErrorKey(error));
          }
        },
      });
  }

  protected nameOf({ fullName, profile }: UserDetails): string {
    return personName(this.language.code(), fullName, profile.fullNameEn);
  }

  protected async setActive(user: UserDetails, active: boolean): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: active ? 'identity.users.activate' : 'identity.users.deactivate',
      acceptKey: active ? 'identity.users.activate' : 'identity.users.deactivate',
      messageKey: active ? 'identity.users.activateConfirm' : 'identity.users.deactivateConfirm',
      params: { name: this.nameOf(user) },
      danger: !active,
    });
    if (ok) {
      this.run(
        this.api.setUserActive(user.id, active),
        active ? 'identity.users.activated' : 'identity.users.deactivated',
      );
    }
  }

  protected resendInvitation(user: UserDetails): void {
    this.run(this.api.resendInvitation(user.id), 'identity.users.invitationResent');
  }

  protected async resetPassword(user: UserDetails, sendLink: boolean): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: sendLink ? 'identity.users.resetWithLink' : 'identity.users.resetWithTemporary',
      messageKey: 'identity.users.resetConfirm',
      params: { name: this.nameOf(user) },
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.api.resetUserPassword(user.id, sendLink).subscribe({
      next: (result) => {
        this.temporaryPassword.set(result.temporaryPassword);
        this.notifications.success(
          sendLink ? 'identity.users.resetLinkSent' : 'identity.users.resetDone',
        );
        this.load();
      },
      error: (error: ApiError) => this.message.set(inlineErrorKey(error)),
    });
  }

  protected async revokeAccess(user: UserDetails): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'identity.users.revokeAccess',
      messageKey: 'identity.users.revokeAccessConfirm',
      params: { name: this.nameOf(user) },
      danger: true,
    });
    if (ok) {
      this.run(this.api.revokeUserAccess(user.id), 'identity.users.accessRevoked');
    }
  }

  protected async endSession(user: UserDetails, session: SessionItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'identity.sessions.end',
      messageKey: 'identity.sessions.endConfirm',
      danger: true,
    });
    if (ok) {
      this.api.revokeUserSession(user.id, session.id).subscribe({
        next: () => this.sessions.reload(),
        error: (error: ApiError) => this.message.set(inlineErrorKey(error)),
      });
    }
  }

  private run(request: Observable<void>, successKey: string): void {
    this.message.set(null);
    request.subscribe({
      next: () => {
        this.notifications.success(successKey);
        this.load();
        if (this.auth.hasPermission(P.sessionsManage)) {
          this.sessions.reload();
        }
      },
      error: (error: ApiError) => this.message.set(inlineErrorKey(error)),
    });
  }

  protected load(): void {
    this.failed.set(false);
    this.api.user(this.userId()).subscribe({
      next: (user) => this.apply(user),
      error: (error: ApiError) => {
        this.failed.set(true);
        showNotFoundOn404(this.router, error);
      },
    });
  }

  private apply(user: UserDetails): void {
    this.user.set(user);
    this.form.reset({
      fullName: user.fullName,
      email: user.email,
      phoneNumber: localPhone(user.phoneNumber),
      preferredLanguage: user.preferredLanguage ?? 'ar',
    });
    resetPersonProfile(this.form.controls.profile, user.profile);
    if (!this.auth.hasPermission(P.usersUpdate)) {
      this.form.disable();
    }
  }
}
