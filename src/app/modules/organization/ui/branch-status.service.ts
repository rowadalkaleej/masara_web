import { Injectable, inject } from '@angular/core';
import { AuthService, NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { firstValueFrom } from 'rxjs';
import { OrganizationApi } from '../data-access/organization.api';
import { BranchDetails } from '../data-access/models';

/**
 * Activate or deactivate a branch after a confirmation that says what happens (BR-008, decision D4): users
 * assigned only there are signed out, nothing is deleted. The user's own branch list is reloaded so the
 * branch switcher follows at once.
 */
@Injectable({ providedIn: 'root' })
export class BranchStatusService {
  private readonly api = inject(OrganizationApi);
  private readonly confirm = inject(ConfirmService);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  async toggle(branch: {
    id: string;
    code: string;
    isActive: boolean;
  }): Promise<BranchDetails | null> {
    const deactivate = branch.isActive;
    const ok = await this.confirm.ask({
      titleKey: deactivate ? 'organization.branches.deactivate' : 'organization.branches.activate',
      messageKey: deactivate
        ? 'organization.branches.deactivateMessage'
        : 'organization.branches.activateMessage',
      params: { code: branch.code },
      acceptKey: deactivate ? 'organization.branches.deactivate' : 'organization.branches.activate',
      danger: deactivate,
    });
    if (!ok) {
      return null;
    }
    try {
      const updated = await firstValueFrom(
        deactivate ? this.api.deactivateBranch(branch.id) : this.api.activateBranch(branch.id),
      );
      this.notifications.success(
        deactivate ? 'organization.branches.deactivated' : 'organization.branches.activated',
      );
      await this.auth.loadAccess();
      return updated;
    } catch {
      return null;
    }
  }
}
