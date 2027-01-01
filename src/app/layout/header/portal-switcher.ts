import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AuthService,
  GUARDIAN_PORTAL_CLOSED_PATH,
  NotificationService,
  Portal,
  openAgain,
} from '@core';
import { MenuFocusDirective } from '@shared';

const HOME_PATH = '/home';

/**
 * The portal the user works in, and a menu to switch to the other one. Shown only to someone who is both staff and a
 * guardian. Switching opens the home page of the other portal: the current page may not exist there.
 */
@Component({
  selector: 'app-portal-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    TranslocoPipe,
  ],
  template: `
    @if (auth.hasBothPortals() && auth.portal(); as current) {
      <button
        matButton="outlined"
        type="button"
        class="switch"
        [matMenuTriggerFor]="menu"
        [attr.aria-label]="
          ('layout.portals.' + current | transloco) + ', ' + ('layout.switchPortal' | transloco)
        "
      >
        <mat-icon [svgIcon]="icons[current]" />
        <span class="name">{{ 'layout.portals.' + current | transloco }}</span>
        <mat-icon class="arrow" svgIcon="arrow_drop_down" iconPositionEnd />
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        @for (portal of all; track portal) {
          <button
            mat-menu-item
            type="button"
            [class.on]="portal === current"
            [attr.aria-current]="portal === current ? 'true' : null"
            (click)="switchTo(portal)"
          >
            <mat-icon [svgIcon]="icons[portal]" />
            <span>{{ 'layout.portals.' + portal | transloco }}</span>
          </button>
        }
      </mat-menu>
    }
  `,
  styles: `
    .switch {
      --mat-button-outlined-label-text-color: var(--color-text);
      white-space: nowrap;
    }
    .on {
      background: var(--color-primary-soft);
    }
    @media (max-width: 560px) {
      .switch {
        min-inline-size: 0;
        padding-inline: 12px;
      }
      .switch mat-icon {
        margin-inline: 0;
      }
      .name,
      .switch .arrow {
        display: none;
      }
    }
  `,
})
export class PortalSwitcher {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  protected readonly all: readonly Portal[] = ['staff', 'guardian'];
  protected readonly icons: Record<Portal, string> = {
    staff: 'badge',
    guardian: 'family_restroom',
  };
  private lastChoice = 0;

  protected async switchTo(portal: Portal): Promise<void> {
    const choice = ++this.lastChoice;
    const isCurrent = portal === this.auth.portal();
    // Asked for the current portal too: that gives up a switch still loading.
    const result = await this.auth.switchPortal(portal);
    if (isCurrent || choice !== this.lastChoice) {
      return;
    }
    if (result === 'switched') {
      await this.openHome();
    } else if (result === 'closed') {
      await this.router.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
    } else if (result === 'failed') {
      this.notifications.error('errors.unavailable');
    }
  }

  /** The home page is made for one portal, so one that is already open is made anew. */
  private async openHome(): Promise<void> {
    const isHome = this.router.url.split(/[?#]/)[0] === HOME_PATH;
    await (isHome ? openAgain(this.router, HOME_PATH) : this.router.navigateByUrl(HOME_PATH));
  }
}
