import {
  AHMED,
  ApiAs,
  EVERY_BROWSER,
  MOHAMED_NAME,
  expect,
  holdRequests,
  openedDialog,
  signIn,
  test,
} from './support';

const USERS = /\/api\/v1\/identity\/users\?/;

test(
  'a search field offers nobody while it searches, so that a press meets nobody who moves',
  { tag: EVERY_BROWSER },
  async ({ page, request }) => {
    const branch = await (await ApiAs.signIn(request, AHMED)).branchId('RUH');
    await signIn(page, AHMED);
    await page.goto(`/organization/branches/${branch}`);
    await page.getByRole('button', { name: 'Change manager' }).click();
    const dialog = await openedDialog(page);
    const field = dialog.locator('#manager');
    const options = page.getByRole('option');
    await field.fill('demo.masara');
    await expect(options.filter({ hasText: '@' }).nth(1)).toBeVisible();

    const users = await holdRequests(page, USERS, 'GET');
    const place = (await options.first().boundingBox())!;
    const pointer = [place.x + place.width / 2, place.y + 10] as const;
    await field.fill('Mohamed');
    // At once, and also when the request is sent.
    await expect(options).toHaveText(['Searching'], { timeout: 1000 });
    await expect(options).toBeDisabled();
    await expect.poll(() => users.sent()).toBe(1);
    await expect(options).toHaveText(['Searching']);

    // Pressed before the answer and let go after it: nobody is chosen.
    await page.mouse.move(...pointer);
    await page.mouse.down();
    users.release();
    const mohamed = options.filter({ hasText: MOHAMED_NAME }).first();
    await expect(mohamed).toBeVisible();
    await page.mouse.up();
    await expect(field).toHaveValue('Mohamed');
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

    await mohamed.click();
    await expect(field).toHaveValue(MOHAMED_NAME);
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  },
);
