import { DOCUMENT, ElementRef, Signal, afterRenderEffect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { filter, fromEvent, merge } from 'rxjs';
import { BarAction, MenuAction, TitleMenu } from './title-menu';

/** What a title bar has now. */
interface Bar {
  buttons: Signal<readonly BarAction[]>;
  menu: Signal<readonly MenuAction[]>;
  titleMenu: Signal<TitleMenu | undefined>;
  /** The one that stays beside the menu on a phone. */
  staying: Signal<BarAction | undefined>;
}

/** Stands for the button of the menu, which is no action. */
const MORE = '';

/**
 * Keeps the focus in a title bar that changes its shape. Whoever had it in the bar or in its menu, and lost it with what went away,
 * gets it on the same action, else on the menu, else on the button that stays on a phone, and on the title of the page when no button is
 * left. Somebody who is elsewhere on the page is left alone. Call it in the constructor of the bar.
 */
export function keepFocus({ buttons, menu, titleMenu, staying }: Bar): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const dialog = inject(MatDialog);
  /** The key of the action that had the focus last. Null once somebody is elsewhere. */
  let last: string | null = null;

  const note = ({ target }: Event) => {
    if (!(target instanceof Element)) return;
    const action = target.closest<HTMLElement>('[data-action]');
    if (action) last = action.dataset['action']!;
    // The menu gives the focus to its button when something was chosen in it.
    else if (host.contains(target)) last = menu().some(({ key }) => key === last) ? last : MORE;
    // A menu or a dialog stands over the page.
    else if (!target.closest('.cdk-overlay-container')) last = null;
  };
  // Not every browser gives the focus to what is pressed: in the menu it counts all the same, because the menu has the focus.
  const pressed = fromEvent(document, 'click', { capture: true }).pipe(
    filter(({ target }) => !host.contains(target as Node)),
  );
  merge(fromEvent(document, 'focusin'), pressed).pipe(takeUntilDestroyed()).subscribe(note);

  const buttonOf = (key: string | undefined) =>
    [...host.querySelectorAll<HTMLElement>('[data-action]')].find(
      ({ dataset }) => dataset['action'] === key,
    );
  const titleOfPage = () => host.closest('app-page-header')?.querySelector('h1');
  const giveBack = () => {
    const active = document.activeElement;
    // Those keep the focus themselves while they are open.
    if (last === null || dialog.openDialogs.length || titleMenu()?.isOpen()) return;
    if (active && active !== document.body) return;
    // While its button is disabled it cannot take the focus. It does when it is enabled again.
    const own = buttonOf(last);
    const more = titleMenu();
    if (own) own.focus();
    else if (more) more.focus();
    else (buttonOf(staying()?.key) ?? titleOfPage())?.focus();
  };
  afterRenderEffect(() => {
    buttons();
    menu();
    giveBack();
  });
  // What it was opened from can be gone when it closes.
  dialog.afterAllClosed.pipe(takeUntilDestroyed()).subscribe(giveBack);
}
