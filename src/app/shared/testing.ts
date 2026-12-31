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
