import { AHMED, expect, signIn, test } from './support';

// The shell on a phone: the sidebar is a drawer behind the top bar's menu button.
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the menu button opens the navigation, and choosing a page closes it', async ({ page }) => {
    await signIn(page, AHMED);
    const toggle = page.locator('#nav-toggle');
    const users = page.locator('app-sidebar').getByRole('link', { name: 'Users' });

    await expect(users).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('app-sidebar a').first()).toBeFocused();

    await users.click();
    await expect(page).toHaveURL(/\/identity\/users/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(users).toBeHidden();

    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(users).toBeHidden();
  });

  test.describe('in Arabic', () => {
    test.use({ language: 'ar' });

    test('the drawer opens from the right', async ({ page }) => {
      await signIn(page, AHMED);
      await page.locator('#nav-toggle').click();
      const drawer = page.locator('app-sidebar');
      await expect
        .poll(async () => {
          const box = await drawer.boundingBox();
          return box ? Math.round(box.x + box.width) : null;
        })
        .toBe(390);
    });
  });
});

test('on a desktop the sidebar stays open and there is no menu button', async ({ page }) => {
  await signIn(page, AHMED);
  await expect(page.locator('#nav-toggle')).toHaveCount(0);
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Users' })).toBeVisible();
});
