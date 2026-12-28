import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, GUARDIAN_PORTAL_CLOSED_PATH } from '../auth/auth.service';
import { Portal } from '../auth/portal';
import { NotificationService } from '../notifications/notification.service';

/**
 * Opens links that say which portal they belong to, such as those of notifications. Someone with both portals is moved
 * to that one first. The link alone does not tell: a conversation has the same address in both.
 */
@Injectable({ providedIn: 'root' })
export class PortalLinks {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  /** Without a `portal` (or from an older API, which does not send it) the link opens where the person is. */
  async open(link: string, portal: Portal | null | undefined): Promise<void> {
    const moves = !!portal && this.auth.hasBothPortals() && portal !== this.auth.portal();
    const result = moves ? await this.auth.switchPortal(portal) : 'switched';
    if (result === 'dropped') {
      return;
    }
    if (result === 'closed') {
      await this.router.navigateByUrl(GUARDIAN_PORTAL_CLOSED_PATH);
      return;
    }
    // Someone left with one portal opens the link there, like anyone who has one.
    if (result === 'failed' && this.auth.hasBothPortals()) {
      this.notifications.error('errors.unavailable');
      return;
    }
    await this.router.navigateByUrl(link);
  }
}
