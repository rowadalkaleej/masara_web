import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { AuthService, LanguageService } from '@core';
import { BranchSwitcher } from './branch-switcher';
import { NotificationBell } from './notification-bell';
import { PortalSwitcher } from './portal-switcher';

/**
 * White top bar: portal and branch switchers, language toggle and the user menu (profile, sessions, password, sign
 * out).
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    RouterLink,
    BranchSwitcher,
    NotificationBell,
    PortalSwitcher,
    MatButton,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatDivider,
  ],
  template: `
    <header class="top">
      <a class="skip" href="#main-content">{{ 'layout.skipToContent' | transloco }}</a>
      @if (showMenuButton()) {
        <button
          matIconButton
          type="button"
          id="nav-toggle"
          class="menu"
          aria-controls="main-nav"
          [attr.aria-expanded]="menuOpen()"
          [attr.aria-label]="'layout.openNavigation' | transloco"
          (click)="menuToggle.emit()"
        >
          <mat-icon svgIcon="menu" />
        </button>
      }
      <span class="top-sp"></span>
      <div
        class="top-end"
        [class.one-portal]="!auth.hasBothPortals()"
        [class.both-portals]="auth.hasBothPortals()"
      >
        <app-portal-switcher />
        <app-branch-switcher />
        <button
          matButton
          type="button"
          class="lang"
          [attr.aria-label]="'layout.switchLanguage' | transloco"
          (click)="language.toggle()"
        >
          <mat-icon svgIcon="language" />
          <span class="lang-name">{{ 'layout.switchLanguage' | transloco }}</span>
        </button>
        @if (auth.user(); as user) {
          @if (!user.mustChangePassword) {
            <app-notification-bell />
          }
          <button matButton type="button" class="user" [matMenuTriggerFor]="userMenu">
            <span class="avatar" aria-hidden="true">{{ initials(user.fullName) }}</span>
            <span class="user-name" dir="auto">{{ user.fullName }}</span>
            <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
          </button>
          <mat-menu #userMenu="matMenu" xPosition="before">
            <div class="menu-head">
              <div class="menu-name">{{ user.fullName }}</div>
              <div class="menu-email" dir="ltr">{{ user.email }}</div>
            </div>
            <mat-divider />
            @if (!user.mustChangePassword) {
              <a mat-menu-item routerLink="/me">
                <mat-icon svgIcon="person" />
                <span>{{ 'layout.myProfile' | transloco }}</span>
              </a>
              <a mat-menu-item routerLink="/me/sessions">
                <mat-icon svgIcon="devices" />
                <span>{{ 'layout.mySessions' | transloco }}</span>
              </a>
            }
            <a mat-menu-item routerLink="/me/password">
              <mat-icon svgIcon="password" />
              <span>{{ 'layout.changePassword' | transloco }}</span>
            </a>
            <mat-divider />
            <button mat-menu-item type="button" (click)="auth.signOut()">
              <mat-icon svgIcon="logout" />
              <span>{{ 'layout.signOut' | transloco }}</span>
            </button>
          </mat-menu>
        }
      </div>
    </header>
  `,
  styles: `
    .top {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      min-block-size: 72px;
      padding-block: 8px;
      padding-inline: 24px;
      background: var(--color-surface);
      border-block-end: 1px solid var(--color-border);
    }
    .menu {
      margin-inline-start: -8px;
      color: var(--color-text);
    }
    .top-sp {
      flex: 1 1 0;
    }
    .top-end {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .lang {
      --mat-button-text-label-text-color: var(--color-text-secondary);
    }
    .user {
      --mat-button-text-label-text-color: var(--color-text);
    }
    .avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 36px;
      block-size: 36px;
      margin-inline-end: 12px;
      border-radius: var(--radius-sm);
      background: var(--color-primary);
      color: #fff;
      font-size: 13px;
      font-weight: 700;
    }
    .user-name {
      font-weight: 500;
    }
    .menu-head {
      padding: 8px 16px 10px;
    }
    .menu-name {
      font-weight: 600;
    }
    .menu-email {
      color: var(--color-text-muted);
      font-size: 12px;
    }
    /* With both portals the bar is wider than a small tablet: the branch and user names are cut to the room left. */
    .both-portals,
    .both-portals app-branch-switcher {
      display: flex;
      min-inline-size: 0;
    }
    .both-portals > :not(app-branch-switcher, .user) {
      flex-shrink: 0;
    }
    .both-portals .user {
      min-inline-size: 0;
    }
    .both-portals .avatar {
      flex-shrink: 0;
    }
    .both-portals .user-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    @media (max-width: 720px) {
      .both-portals .user {
        flex-shrink: 0;
      }
      .both-portals .avatar {
        margin-inline-end: 0;
      }
      /* Too little room for two names: the branch keeps its own. Out of sight only: it is the name of the button. */
      .both-portals .user-name {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        clip-path: inset(50%);
      }
    }
    @media (max-width: 560px) {
      .top {
        flex-wrap: nowrap;
        gap: 4px;
        padding-inline: 12px;
      }
      .lang-name {
        display: none;
      }
      /* Out of sight only: it is the name of the button. */
      .user-name {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .top-end {
        gap: 4px;
      }
      /* Without the portal switch the branch keeps its name, in the room the other buttons leave. */
      .one-portal,
      .one-portal app-branch-switcher {
        display: flex;
        min-inline-size: 0;
      }
      .one-portal > :not(app-branch-switcher) {
        flex-shrink: 0;
      }
      /* Only its icon is left here: Material's smallest width would take room from the rest. */
      .lang {
        min-inline-size: 0;
        padding-inline: 12px;
      }
      .lang mat-icon {
        margin-inline: 0;
      }
      .both-portals .user {
        padding-inline: 8px;
      }
    }
    .skip {
      position: absolute;
      inset-inline-start: -9999px;
    }
    .skip:focus {
      position: static;
    }
  `,
})
export class Header {
  /** Narrow screens: the sidebar is a drawer this button opens and closes. */
  readonly showMenuButton = input(false);
  readonly menuOpen = input(false);
  readonly menuToggle = output<void>();

  protected readonly language = inject(LanguageService);
  protected readonly auth = inject(AuthService);

  protected initials(fullName: string): string {
    return fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();
  }
}
