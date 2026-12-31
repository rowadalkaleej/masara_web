import { admin, expect, signIn, test } from './support';

// The API is never asked here, because a closed Guardian portal would shut out the guardians of the other specs.

test('closing the Guardian portal keeps the focus on its button while it waits and when it fails', async ({
  page,
}) => {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/guardian-portal/close', async (route) => {
    await answered;
    await route.fulfill({ status: 503, json: {} });
  });
  const { email, password } = admin();
  await signIn(page, email, password);
  await page.goto('/configuration/guardian-portal');
  const close = page.locator('main').getByRole('button', { name: 'Close the Guardian portal' });
  await close.focus();
  await page.keyboard.press('Enter');
  const question = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  const sent = page.waitForRequest('**/guardian-portal/close');
  await question.getByRole('button', { name: 'Close the Guardian portal' }).click();
  await sent;
  await expect(question).toHaveCount(0);
  await expect(close).toBeFocused();
  await expect(close).toHaveAttribute('aria-disabled', 'true');

  answer();
  await expect(close).not.toHaveAttribute('aria-disabled', 'true');
  await expect(close).toBeFocused();
});
