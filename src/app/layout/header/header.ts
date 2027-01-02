import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { AuthService, LanguageService } from '@core';
import { MenuFocusDirective, TextLangDirective, PersonNamePipe } from '@shared';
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
    PersonNamePipe,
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
    MenuFocusDirective,
    MatDivider,
    TextLangDirective,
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
      <div class="top-end" [class.both-portals]="auth.hasBothPortals()">
        <app-portal-switcher />
        <app-branch-switcher />
        <button
          matButton
          type="button"
          class="lang"
          [attr.lang]="language.other()"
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
            <span class="avatar" aria-hidden="true">{{ initials(user | personName) }}</span>
            <span class="user-name" dir="auto"
              ><bdi>{{ user | personName }}</bdi></span
            >
            <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
          </button>
          <mat-menu #userMenu="matMenu" xPosition="before">
            <div class="menu-head">
              <div class="menu-name">
                <bdi>{{ user | personName }}</bdi>
              </div>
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
      /* What of a button can be touched goes past the edge of a phone: see .skip. */
      overflow-x: clip;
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
    /* Long names make the bar wider than a tablet: the names of the branch and the user are cut to the room left. */
    .top-end {
      display: flex;
      align-items: center;
      gap: 8px;
      min-inline-size: 0;
    }
    /* Not below the room for a short branch name, with some to spare: not every computer draws the letters equally wide. The
       user's name gives way. Empty without a choice of branches. */
    .top-end app-branch-switcher:not(:empty) {
      display: flex;
      min-inline-size: 8rem;
    }
    .top-end > :not(app-branch-switcher, .user) {
      flex-shrink: 0;
    }
    .lang {
      --mat-button-text-label-text-color: var(--color-text-secondary);
    }
    .user {
      --mat-button-text-label-text-color: var(--color-text);
    }
    /* Two classes: Material's own rule for the width and the padding of a button wins over one. */
    .top-end .user {
      min-inline-size: 0;
    }
    .avatar {
      display: inline-flex;
      flex-shrink: 0;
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
      overflow: hidden;
      font-weight: 500;
      text-overflow: ellipsis;
      white-space: nowrap;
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
    @media (max-width: 720px) {
      .both-portals .user {
        flex-shrink: 0;
      }
      .both-portals .avatar {
        margin-inline-end: 0;
      }
      /* Too little room for two names beside the portal switch: the branch keeps its own. Out of sight only: it is the
         name of the button. */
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
        clip-path: inset(50%);
      }
      .top-end {
        gap: 4px;
      }
      /* The branch gets the room the other buttons leave, however little. */
      .top-end app-branch-switcher:not(:empty) {
        min-inline-size: 0;
      }
      .top-end .user {
        flex-shrink: 0;
        padding-inline: 8px;
      }
      .avatar {
        margin-inline-end: 0;
      }
      /* Only its icon is left here: Material's smallest width would take room from the rest. */
      .lang {
        min-inline-size: 0;
        padding-inline: 12px;
      }
      .lang mat-icon {
        margin-inline: 0;
      }
    }
    /* Above the page, not beside it: there it makes the page wider in Firefox on a phone. */
    .skip {
      position: absolute;
      inset-block-start: -9999px;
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
