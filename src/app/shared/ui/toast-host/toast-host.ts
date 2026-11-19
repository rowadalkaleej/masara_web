import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { MessageService } from 'primeng/api';
import { Toast } from 'primeng/toast';
import { NotificationService } from '@core';

/** Shows `NotificationService` notifications as PrimeNG toasts. Placed once, in the shell. */
@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Toast],
  providers: [MessageService],
  template: `<p-toast position="top-center" />`,
})
export class ToastHost {
  private readonly notifications = inject(NotificationService);
  private readonly messages = inject(MessageService);
  private readonly transloco = inject(TranslocoService);

  constructor() {
    effect(() => {
      const pending = this.notifications.notifications();
      untracked(() => {
        for (const n of pending) {
          this.messages.add({
            severity: n.severity,
            detail: this.transloco.translate(n.messageKey, n.params ?? {}),
            life: n.severity === 'error' ? 6000 : 4000,
          });
          this.notifications.dismiss(n.id);
        }
      });
    });
  }
}
