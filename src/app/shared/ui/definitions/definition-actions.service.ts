import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, NotificationService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import { apiErrorKey } from '../../definitions/definition-config';
import { ConfirmService } from '../confirm-dialog/confirm.service';
import { OrderDialog, OrderDialogData, OrderItem } from './order-dialog';

interface Named {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/**
 * The lifecycle actions every definition screen offers (activate, deactivate, mark reviewed, delete, reorder),
 * each with its confirm and toast. Each returns whether something changed, so the caller reloads.
 */
@Injectable({ providedIn: 'root' })
export class DefinitionActions {
  private readonly apis = inject(DefinitionApis);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  async toggle(type: string, row: Named): Promise<boolean> {
    const activate = !row.isActive;
    const ok = await this.confirm.ask({
      titleKey: activate ? 'definitions.actions.activate' : 'definitions.actions.deactivate',
      messageKey: activate
        ? 'definitions.actions.activateMessage'
        : 'definitions.actions.deactivateMessage',
      params: { code: row.code },
      danger: !activate,
    });
    if (!ok) {
      return false;
    }
    return this.run(
      this.apis.for(type).setActive(row.id, activate),
      activate ? 'definitions.actions.activated' : 'definitions.actions.deactivated',
    );
  }

  async review(type: string, row: Named): Promise<boolean> {
    const ok = await this.confirm.ask({
      titleKey: 'definitions.actions.review',
      messageKey: 'definitions.actions.reviewMessage',
      params: { code: row.code },
    });
    return ok && this.run(this.apis.for(type).review(row.id), 'definitions.actions.reviewed');
  }

  async delete(type: string, row: Named): Promise<boolean> {
    const ok = await this.confirm.ask({
      titleKey: 'definitions.actions.delete',
      messageKey: 'definitions.actions.deleteMessage',
      params: { code: row.code },
      danger: true,
    });
    return ok && this.run(this.apis.for(type).delete(row.id), 'definitions.actions.deleted');
  }

  /** Opens the order dialog for these siblings and saves the new order. */
  async reorder(type: string, parentId: string | null, items: OrderItem[]): Promise<boolean> {
    const ref = this.dialog.open<OrderDialog, OrderDialogData, string[]>(OrderDialog, {
      data: { title: this.transloco.translate('definitions.order.title'), items },
      maxWidth: 'calc(100vw - 32px)',
    });
    const ids = await firstValueFrom(ref.afterClosed());
    return !!ids && this.run(this.apis.for(type).order(parentId, ids), 'definitions.order.saved');
  }

  private async run(
    request: import('rxjs').Observable<unknown>,
    success: string,
  ): Promise<boolean> {
    try {
      await firstValueFrom(request, { defaultValue: null });
      this.notifications.success(success);
      return true;
    } catch (e) {
      const error = e as ApiError;
      if (error.status && error.status < 500 && error.status !== 403 && error.code) {
        if (error.code !== 'common.concurrency_conflict') {
          this.notifications.error(apiErrorKey(error.code), error.args);
        }
      }
      return false;
    }
  }
}
