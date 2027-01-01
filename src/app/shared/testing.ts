/**
 * The element that has the focus. Fails when its text or its label does not have the name, and says what has the focus
 * instead. A test that reads `document.activeElement.textContent` passes too when the focus is lost, because the page
 * itself has it then, with every text on it. Test helper only.
 */
export function expectFocusOn(name: string): HTMLElement {
  const active = document.activeElement as HTMLElement | null;
  const instead = (what: string) => new Error(`The focus should be on "${name}", but ${what}`);
  if (!active || active.matches('html, body')) throw instead('nothing on the page has it');
  if (active.matches('[role="dialog"], [role="alertdialog"]')) {
    throw instead('the whole dialog has it');
  }
  const text = active.textContent.replace(/\s+/g, ' ').trim();
  const label = active.getAttribute('aria-label') ?? '';
  if (text.includes(name) || label.includes(name)) return active;
  const tag = (active.cloneNode() as HTMLElement).outerHTML.replace(/<\/.*$/, '');
  throw instead(`${tag} has it: "${text}"`);
}

/**
 * The button that has the focus waits for an answer: it cannot be pressed again, and is not `disabled`, because a browser
 * takes the focus from such a button. The DOM of the unit tests does not. Test helper only.
 */
export function expectFocusWaitsOn(name: string): void {
  const button = expectFocusOn(name);
  if (button.matches(':disabled')) {
    throw new Error(`"${name}" is disabled, so it loses the focus in a browser`);
  }
  if (button.getAttribute('aria-disabled') !== 'true') {
    throw new Error(`"${name}" does not wait: it can be pressed again`);
  }
}

/**
 * The button that has the focus has nothing to do now. It keeps the focus, as one that waits, and says why once: a screen
 * reader reads the reason after the name. Test helper only.
 */
export function expectFocusNotNowOn(name: string, reason: string): void {
  expectFocusWaitsOn(name);
  const ids = document.activeElement!.getAttribute('aria-describedby')?.split(' ') ?? [];
  const said = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
  if (said !== reason) throw new Error(`"${name}" should say "${reason}", but says "${said}"`);
}

/** Neither `disabled` nor waiting: `disabled` alone says nothing of a button that waits. Test helper only. */
export const canBePressed = (button: Element): boolean =>
  !button.matches(':disabled, [aria-disabled="true"]');

/** Presses Escape, which closes a dialog that may be closed. Test helper only. */
export function pressEscape(): void {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
  );
}

/**
 * Tries to leave the open dialog in each way there is: its button to close, Escape, and a click beside it. Let the page settle
 * before you look whether it is still there. Test helper only.
 */
export function tryToClose(): void {
  const close = document.querySelector<HTMLElement>('mat-dialog-container [mat-dialog-close]');
  const outside = document.querySelector<HTMLElement>('.cdk-overlay-dark-backdrop');
  if (!close || !outside) throw new Error('No dialog with a button to close is open');
  close.click();
  pressEscape();
  outside.click();
}
