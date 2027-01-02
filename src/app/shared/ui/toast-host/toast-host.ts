import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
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
import { AppNotification, LanguageService, NotificationService, loadTexts } from '@core';
import { EMPTY, Observable, catchError, filter, switchMap } from 'rxjs';
import { translationChanges } from '../../i18n/translation-changes';
import { Sentence, markNames } from '../sentence/sentence';

/** What the person has to know. The others only say that something was done. */
const isSerious = ({ severity }: AppNotification) => severity === 'error' || severity === 'warn';

/** The same words, as when several requests of a page fail together. */
const isSame = (a: AppNotification, b: AppNotification) =>
  a.severity === b.severity &&
  a.messageKey === b.messageKey &&
  JSON.stringify(a.params) === JSON.stringify(b.params);

/**
 * One message, as the snack bar of Material for a text, with the names in it marked with their language. It follows the language of
 * the app while it shows.
 */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel, Sentence],
  template: `
    <div matSnackBarLabel><app-sentence [text]="message()" /></div>
    <div matSnackBarActions>
      <button matButton matSnackBarAction type="button" (click)="bar.dismissWithAction()">
        {{ close() }}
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
  private readonly notification = inject<AppNotification>(MAT_SNACK_BAR_DATA);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly texts = translationChanges();

  protected readonly message = this.translated(
    this.notification.messageKey,
    markNames(this.notification.params ?? {}),
  );
  protected readonly close = this.translated('common.close');

  constructor() {
    const dir = inject(LanguageService).dir;
    // The CDK gives an overlay its direction once, when it opens.
    effect(() => this.host.closest('.cdk-overlay-container [dir]')?.setAttribute('dir', dir()));

    // Runs before the new words are on the page.
    let before = '';
    effect(() => {
      const words = `${this.message()} ${this.close()}`;
      if (before && before !== words) this.keepSilent();
      before = words;
    });

    toObservable(this.texts)
      .pipe(
        switchMap(() => this.loadWords()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  private translated(key: string, params?: Record<string, unknown>) {
    return computed(() => {
      this.texts();
      return this.transloco.translate<string>(key, params);
    });
  }

  /**
   * A screen reader has read this message, and must not read it again for its new words. Before it has, the message does not yet stand
   * in the live element, so it is read in the new language. The role, which Material adds for Firefox, is live by itself.
   */
  private keepSilent(): void {
    const live = this.host.closest('[aria-live]');
    live?.setAttribute('aria-live', 'off');
    live?.removeAttribute('role');
  }

  /** A module's texts come in a new language with its pages. Who has gone on to another module has none of them open. */
  private loadWords(): Observable<unknown> {
    const { messageKey } = this.notification;
    const lang = this.transloco.getActiveLang();
    const isMissing = () => !(messageKey in this.transloco.getTranslation(lang));
    if (!isMissing()) return EMPTY;
    return this.transloco.load(lang).pipe(
      catchError(() => EMPTY),
      filter(isMissing),
      switchMap(() => loadTexts(this.transloco, messageKey.split('.')[0])),
    );
  }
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
      data: n,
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
