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
 * What a button says of why there is nothing to do now, as a screen reader reads it after the name; null for one that can be
 * pressed. Fails for a button that is `disabled`, which nobody reaches with the keyboard to hear why. Test helper only.
 */
export function whyNot(button: Element): string | null {
  if (button.matches(':disabled')) throw new Error(`"${button.textContent}" is disabled`);
  if (button.getAttribute('aria-disabled') !== 'true') return null;
  const ids = button.getAttribute('aria-describedby')?.split(' ') ?? [];
  const said = ids.map((id) => document.getElementById(id)?.textContent ?? '');
  return said.join(' ').trim().replace(/\s+/g, ' ');
}

/**
 * The button that has the focus has nothing to do now. It keeps the focus, as one that waits, and says why once: a screen
 * reader reads the reason after the name. Test helper only.
 */
export function expectFocusNotNowOn(name: string, reason: string): void {
  expectFocusWaitsOn(name);
  const said = whyNot(document.activeElement!);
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

/**
 * Presses the arrow of the first of three entries until it is the last, and once more, each time on what has the focus, as somebody
 * with a keyboard does. Fails when another entry moves, when the focus does not stay with the entry, or when its new place is not
 * read. `nameAt` gives the name that the arrows of the entry have at a place. Test helper only.
 */
export async function expectArrowsToFollow(
  press: (button: HTMLElement) => unknown,
  order: () => string[],
  [a, b, c]: readonly [string, string, string],
  nameAt: (name: string, place: number) => string = (name) => name,
): Promise<void> {
  const down = (place: number) => `definitions.order.down · ${nameAt(a, place)}`;
  const pressAgain = async (...expected: string[]) => {
    await press(document.activeElement as HTMLElement);
    const now = order().join(', ');
    if (now !== expected.join(', ')) throw new Error(`${now}, and not ${expected.join(', ')}`);
  };
  document.querySelector<HTMLElement>(`button[aria-label="${down(1)}"]`)!.focus();
  await pressAgain(b, a, c);
  expectFocusOn(down(2));
  await pressAgain(b, c, a);
  expectFocusNotNowOn(down(3), 'definitions.order.isLast');
  await pressAgain(b, c, a);
  expectFocusNotNowOn(down(3), 'definitions.order.isLast');
  // The announcer waits a moment.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const said = document.querySelector('.cdk-live-announcer-element')?.textContent ?? '';
  if (!said.includes('definitions.order.moved'))
    throw new Error(`The new place is not read: ${said}`);
}
