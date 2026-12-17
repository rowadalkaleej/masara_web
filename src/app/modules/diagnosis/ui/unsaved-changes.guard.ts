import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmService } from '@shared';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks before leaving a form with unsaved edits. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.hasUnsavedChanges() ||
  inject(ConfirmService).ask({
    titleKey: 'diagnosis.common.unsavedTitle',
    messageKey: 'diagnosis.common.unsavedMessage',
    acceptKey: 'diagnosis.common.leave',
    danger: true,
  });
