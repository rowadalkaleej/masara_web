import { Injector, inject, runInInjectionContext } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AuthService } from '@core';
import { ConfirmService, unsavedChangesGuard } from '@shared';
import type { GroupPage } from './group-page';
import type { SessionPage } from './session-page';

/** Saves the record before the page of a session is left, and asks only when something is still not saved. */
export const leaveSessionGuard: CanDeactivateFn<SessionPage | null> = async (page, ...rest) => {
  const injector = inject(Injector);
  if (page && inject(AuthService).isAuthenticated()) await page.saveToLeave();
  return runInInjectionContext(
    injector,
    () => unsavedChangesGuard(page, ...rest) as boolean | Promise<boolean>,
  );
};

/** The same for the board of a group. The question says for whom something is not saved. */
export const leaveGroupGuard: CanDeactivateFn<GroupPage | null> = async (page) => {
  const auth = inject(AuthService);
  const confirm = inject(ConfirmService);
  if (page && auth.isAuthenticated()) await page.saveToLeave();
  if (!page?.hasUnsavedChanges() || !auth.isAuthenticated()) return true;
  return confirm.ask({
    titleKey: 'common.unsavedTitle',
    messageKey: 'iep.group.unsaved',
    params: { names: page.unsavedNames() },
    acceptKey: 'common.leave',
    danger: true,
  });
};
