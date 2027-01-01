import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_SNACK_BAR_DATA,
  MatSnackBar,
  MatSnackBarAction,
  MatSnackBarActions,
  MatSnackBarLabel,
  MatSnackBarRef,
} from '@angular/material/snack-bar';
import { TranslocoService } from '@jsverse/transloco';
import { AppNotification, NotificationService } from '@core';
import { Sentence, markNames } from '../sentence/sentence';

/** What the person has to know. The others only say that something was done. */
const isSerious = ({ severity }: AppNotification) => severity === 'error' || severity === 'warn';

/** The same words, as when several requests of a page fail together. */
const isSame = (a: AppNotification, b: AppNotification) =>
  a.severity === b.severity &&
  a.messageKey === b.messageKey &&
  JSON.stringify(a.params) === JSON.stringify(b.params);

/** One message, as the snack bar of Material for a text, with the names in it marked with their language. */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel, Sentence],
  template: `
    <div matSnackBarLabel><app-sentence [text]="data.message" /></div>
    <div matSnackBarActions>
      <button matButton matSnackBarAction type="button" (click)="bar.dismissWithAction()">
        {{ data.action }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
    }
  `,
})
export class Toast {
  protected readonly bar = inject(MatSnackBarRef);
  protected readonly data = inject<{ message: string; action: string }>(MAT_SNACK_BAR_DATA);
}

/**
 * Shows `NotificationService` notifications as Material snack bars, one at a time (Material shows a single snack bar, so a
 * burst would otherwise keep only the last). An error or a warning stands before the others that wait, and takes the place of
 * one of them that shows, but never of another error or warning. The same one is not added again while it shows or waits. Placed
 * once, in the shell.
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
  private showing: { notification: AppNotification; ref: MatSnackBarRef<Toast> } | null = null;

  constructor() {
    effect(() => {
      const pending = this.notifications.notifications();
      untracked(() => {
        for (const n of pending) {
          this.add(n);
          this.notifications.dismiss(n.id);
        }
        this.showNext();
      });
    });
  }

  private add(n: AppNotification): void {
    const given = [...(this.showing ? [this.showing.notification] : []), ...this.waiting];
    if (isSerious(n) && given.some((other) => isSame(other, n))) return;
    const next = isSerious(n) ? this.waiting.findIndex((other) => !isSerious(other)) : -1;
    this.waiting.splice(next < 0 ? this.waiting.length : next, 0, n);
  }

  private showNext(): void {
    const [n] = this.waiting;
    if (!n) return;
    if (this.showing) {
      // Once that one is gone, this is called again.
      if (isSerious(n) && !isSerious(this.showing.notification)) this.showing.ref.dismiss();
      return;
    }
    this.waiting.shift();
    const ref = this.snackBar.openFromComponent(Toast, {
      data: {
        message: this.transloco.translate(n.messageKey, markNames(n.params ?? {})),
        action: this.transloco.translate('common.close'),
      },
      duration: n.severity === 'error' ? 6000 : 4000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['masara-toast', `masara-toast-${n.severity}`],
      politeness: n.severity === 'error' ? 'assertive' : 'polite',
    });
    this.showing = { notification: n, ref };
    ref.afterDismissed().subscribe(() => {
      this.showing = null;
      this.showNext();
    });
  }
}
