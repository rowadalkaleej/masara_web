import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AuthService } from '@core';
import { ConfirmService } from '@shared';

/** What would be lost by leaving a page, as the key of its text; null for nothing. */
export interface LosesByLeaving {
  lostByLeaving(): string | null;
}

/**
 * Asks before the names of who received erased data are gone, or the run through the list stops. Like
 * `unsavedChangesGuard` it does not ask when the session has ended.
 */
export const erasureLeaveGuard: CanDeactivateFn<LosesByLeaving | null> = (page) => {
  const messageKey = page?.lostByLeaving();
  return (
    !messageKey ||
    !inject(AuthService).isAuthenticated() ||
    inject(ConfirmService).ask({
      titleKey: 'students.erasure.leave.title',
      messageKey,
      acceptKey: 'common.leave',
      cancelKey: 'students.erasure.leave.stay',
      danger: true,
    })
  );
};
