import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { markNames } from '../sentence/sentence';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';

export interface ConfirmOptions {
  /** Translation keys. */
  titleKey: string;
  messageKey: string;
  params?: Record<string, unknown>;
  acceptKey?: string;
  /** For the button that says no, where "Cancel" would not be clear. */
  cancelKey?: string;
  /** Destructive actions (deactivate, revoke) get a danger-styled accept button. */
  danger?: boolean;
}

/**
 * Promise-based confirmation dialog: `if (await confirm.ask({...})) { ... }`. Features never open
 * Material dialogs for confirmations themselves.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  async ask(options: ConfirmOptions): Promise<boolean> {
    const t = (key: string) => this.transloco.translate(key, markNames(options.params ?? {}));
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      width: '28rem',
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'dialog',
      data: {
        title: t(options.titleKey),
        message: t(options.messageKey),
        accept: t(options.acceptKey ?? 'common.confirm'),
        cancel: t(options.cancelKey ?? 'common.cancel'),
        danger: options.danger ?? false,
      },
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
