import { Page } from '@playwright/test';
import { expect, expectNoViolations, test } from './support';

/** These tests put their own markup on an empty page, so they need neither the app nor the API. */

const html = (main: string) =>
  `<!doctype html><html lang="en"><head><title>Test</title></head><body><main><h1>Test</h1>${main}</main></body></html>`;

/** What Material renders for a message: the content is hidden first, and moves to the live element a moment later. */
function openMessage(shownAfter: number): void {
  const message = document.createElement('mat-snack-bar-container');
  message.innerHTML = `<div class="mat-mdc-snack-bar-label">
      <div aria-hidden="true"><span>Saved</span><button type="button">Close</button></div>
      <div aria-live="polite"></div>
    </div>`;
  document.body.append(message);
  setTimeout(() => {
    const content = message.querySelector('[aria-hidden]')!;
    content.removeAttribute('aria-hidden');
    message.querySelector('[aria-live]')!.append(content);
  }, shownAfter);
}

/** A text that is almost gone, and is removed when its fade ends. */
function fadeText(duration: number): void {
  const text = document.createElement('p');
  text.textContent = 'Saved';
  document.querySelector('main')!.append(text);
  void text
    .animate([{ opacity: 0.3 }, { opacity: 0 }], { duration, fill: 'forwards' })
    .finished.then(() => text.remove());
}

/** Calls `change` once, when axe is put on the page: after the helper has waited, and before axe looks. */
async function whenScanStarts(page: Page, change: (time: number) => void, time: number) {
  await page.evaluate(`{
    let axe;
    let done = false;
    Object.defineProperty(window, 'axe', {
      configurable: true,
      get: () => axe,
      set: (value) => {
        axe = value;
        if (!done) {
          done = true;
          (${change.toString()})(${time});
        }
      },
    });
  }`);
}

test('a message that has just opened is no violation', async ({ page }) => {
  await page.setContent(html(''));
  await page.evaluate(openMessage, 1000);
  await expectNoViolations(page, 'message');
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('a message that opens during the scan is no violation', async ({ page }) => {
  await page.setContent(html(''));
  await whenScanStarts(page, openMessage, 1000);
  await expectNoViolations(page, 'message');
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('a text that fades out during the scan is no violation', async ({ page }) => {
  await page.setContent(html(''));
  await whenScanStarts(page, fadeText, 1000);
  await expectNoViolations(page, 'fading text');
  await expect(page.getByText('Saved')).toHaveCount(0);
});

test('a text that keeps too little contrast is named', async ({ page }) => {
  await page.setContent(html('<p id="pale" style="color: #ccc">Pale</p>'));
  await expect(expectNoViolations(page, 'pale text')).rejects.toThrow(
    'pale text: color-contrast (1) #pale',
  );
});

test('a button that stays in a hidden element is named', async ({ page }) => {
  await page.setContent(
    html('<div id="hidden" aria-hidden="true"><button type="button">Close</button></div>'),
  );
  await expect(expectNoViolations(page, 'hidden button')).rejects.toThrow(
    'hidden button: aria-hidden-focus (1) #hidden',
  );
});
