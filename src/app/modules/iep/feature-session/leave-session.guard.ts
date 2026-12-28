import { Injector, inject, runInInjectionContext } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AuthService } from '@core';
import { unsavedChangesGuard } from '@shared';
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

/** The board of a group saves all of them, and says itself what is in the way. */
export const leaveGroupGuard: CanDeactivateFn<GroupPage | null> = (page) => page?.leave() ?? true;
