import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, IdleWatch } from '@core';
import { TextLangDirective } from '../../directives/text-lang.directive';

/** Says that the user is about to be signed out, and when. Any input answers it, the button too. */
@Component({
  selector: 'app-idle-warning-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatButton,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'auth.idleTitle' | transloco }}</h2>
    <mat-dialog-content>
      <p>{{ 'auth.idleMessage' | transloco }}</p>
      <p class="left" role="timer">
        {{ 'auth.idleTimeLeft' | transloco }} <bdi>{{ timeLeft() }}</bdi>
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="filled" type="button" (click)="watch.stay()">
        {{ 'auth.idleStay' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .left {
      margin-bottom: 0;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class IdleWarningDialog {
  protected readonly watch = inject(IdleWatch);
  private readonly now = signal(Date.now());

  protected readonly timeLeft = computed(() => {
    const seconds = Math.max(0, Math.ceil(((this.watch.warning() ?? 0) - this.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

/** Opens the warning while `IdleWatch` asks for it, and closes every dialog when the session ends: what they show is
 * not for whoever comes next. Placed once, in the root. */
@Component({
  selector: 'app-idle-warning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ``,
})
export class IdleWarning {
  constructor() {
    const dialog = inject(MatDialog);
    const auth = inject(AuthService);
    const watch = inject(IdleWatch);
    const isWarned = computed(() => watch.warning() !== null);
    let warning: MatDialogRef<IdleWarningDialog> | undefined;

    effect(() => {
      const open = isWarned();
      untracked(() => {
        warning?.close();
        warning = open
          ? dialog.open(IdleWarningDialog, {
              role: 'alertdialog',
              width: '28rem',
              maxWidth: 'calc(100vw - 32px)',
              disableClose: true,
            })
          : undefined;
      });
    });
    effect(() => {
      if (!auth.isAuthenticated()) untracked(() => dialog.closeAll());
    });
  }
}
