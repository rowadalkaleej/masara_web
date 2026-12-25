import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AuthService } from '@core';
import { ConfirmService } from '../ui/confirm-dialog/confirm.service';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Asks before leaving a page with unsaved edits. A page that does not say whether it has any is left at once, so
 * that the guard can stand on the routes of pages a config chooses. Nor does it ask when the session has ended: the page
 * must not stay on the screen until somebody answers.
 */
export const unsavedChangesGuard: CanDeactivateFn<Partial<HasUnsavedChanges> | null> = (
  component,
) =>
  !component?.hasUnsavedChanges?.() ||
  !inject(AuthService).isAuthenticated() ||
  inject(ConfirmService).ask({
    titleKey: 'common.unsavedTitle',
    messageKey: 'common.unsavedMessage',
    acceptKey: 'common.leave',
    danger: true,
  });
