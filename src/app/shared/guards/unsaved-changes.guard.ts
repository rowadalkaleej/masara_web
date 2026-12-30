import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AuthService, GUARDIAN_PORTAL_CLOSED_PATH } from '@core';
import { ConfirmOptions, ConfirmService } from '../ui/confirm-dialog/confirm.service';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** What is asked before something that was typed gets lost. */
export const UNSAVED: ConfirmOptions = {
  titleKey: 'common.unsavedTitle',
  messageKey: 'common.unsavedMessage',
  acceptKey: 'common.leave',
  danger: true,
};

/**
 * Asks before leaving a page with unsaved edits. A page that does not say whether it has any is left at once, so
 * that the guard can stand on the routes of pages a config chooses. Nor does it ask when the session has ended or the Guardian portal has closed: the page
 * must not stay on the screen until somebody answers.
 */
export const unsavedChangesGuard: CanDeactivateFn<Partial<HasUnsavedChanges> | null> = (
  component,
  _route,
  _state,
  next,
) =>
  !component?.hasUnsavedChanges?.() ||
  !inject(AuthService).isAuthenticated() ||
  next?.url === GUARDIAN_PORTAL_CLOSED_PATH ||
  inject(ConfirmService).ask(UNSAVED);
