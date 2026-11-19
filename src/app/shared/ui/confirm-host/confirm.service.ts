import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from 'primeng/api';

export interface ConfirmOptions {
  /** Translation keys. */
  titleKey: string;
  messageKey: string;
  params?: Record<string, unknown>;
  acceptKey?: string;
  /** Destructive actions (deactivate, revoke) get a danger-styled accept button. */
  danger?: boolean;
}

/**
 * Promise-based confirmation dialog: `if (await confirm.ask({...})) { ... }`. Rendered by the
 * `<app-confirm-host>` in the shell, so features never touch PrimeNG directly.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly confirmation = new ConfirmationService();
  private readonly transloco = inject(TranslocoService);

  ask(options: ConfirmOptions): Promise<boolean> {
    const t = (key: string) => this.transloco.translate(key, options.params ?? {});
    return new Promise((resolve) => {
      this.confirmation.confirm({
        header: t(options.titleKey),
        message: t(options.messageKey),
        acceptLabel: t(options.acceptKey ?? 'common.confirm'),
        rejectLabel: t('common.cancel'),
        acceptButtonStyleClass: options.danger ? 'p-button-danger' : undefined,
        rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
        closeOnEscape: true,
        accept: () => resolve(true),
        reject: () => resolve(false),
      });
    });
  }
}
