import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { AuthService, LanguageService } from '@core';

/**
 * White top bar: language toggle and the user menu (sign out; My profile and My sessions arrive in W5).
 * The branch switcher (W3) joins them in `.top-end`.
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger, MatDivider],
  template: `
    <header class="top">
      <a class="skip" href="#main-content">{{ 'layout.skipToContent' | transloco }}</a>
      <span class="top-sp"></span>
      <div class="top-end">
        <button matButton type="button" class="lang" (click)="language.toggle()">
          <mat-icon svgIcon="language" />
          {{ 'layout.switchLanguage' | transloco }}
        </button>
        @if (auth.user(); as user) {
          <button
            matButton
            type="button"
            class="user"
            [matMenuTriggerFor]="userMenu"
            [attr.aria-label]="'layout.userMenu' | transloco"
          >
            <span class="avatar" aria-hidden="true">{{ initials(user.fullName) }}</span>
            <span class="user-name">{{ user.fullName }}</span>
            <mat-icon svgIcon="expand_more" />
          </button>
          <mat-menu #userMenu="matMenu" xPosition="before">
            <div class="menu-head">
              <div class="menu-name">{{ user.fullName }}</div>
              <div class="menu-email" dir="ltr">{{ user.email }}</div>
            </div>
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
      gap: 10px;
      flex-wrap: wrap;
      min-block-size: 56px;
      padding-block: 6px;
      padding-inline: 20px;
      background: var(--color-surface);
      border-block-end: 1px solid var(--color-border-strong);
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
      inline-size: 28px;
      block-size: 28px;
      margin-inline-end: 8px;
      border-radius: 50%;
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font-size: 12px;
      font-weight: 700;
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
    @media (max-width: 560px) {
      .user-name {
        display: none;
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
