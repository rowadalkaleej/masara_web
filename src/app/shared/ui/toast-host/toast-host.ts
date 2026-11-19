import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoService } from '@jsverse/transloco';
import { AppNotification, NotificationService } from '@core';

/**
 * Shows `NotificationService` notifications as Material snack bars, one at a time in arrival order
 * (Material shows a single snack bar, so a burst would otherwise keep only the last). Placed once,
 * in the shell.
 */
@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ``,
})
export class ToastHost {
  private readonly notifications = inject(NotificationService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly waiting: AppNotification[] = [];
  private showing = false;

  constructor() {
    effect(() => {
      const pending = this.notifications.notifications();
      untracked(() => {
        for (const n of pending) {
          this.waiting.push(n);
          this.notifications.dismiss(n.id);
        }
        this.showNext();
      });
    });
  }

  private showNext(): void {
    if (this.showing) return;
    const n = this.waiting.shift();
    if (!n) return;
    this.showing = true;
    const ref = this.snackBar.open(
      this.transloco.translate(n.messageKey, n.params ?? {}),
      this.transloco.translate('common.close'),
      {
        duration: n.severity === 'error' ? 6000 : 4000,
        horizontalPosition: 'center',
        verticalPosition: 'top',
        panelClass: ['masara-toast', `masara-toast-${n.severity}`],
        politeness: n.severity === 'error' ? 'assertive' : 'polite',
      },
    );
    ref.afterDismissed().subscribe(() => {
      this.showing = false;
      this.showNext();
    });
  }
}
