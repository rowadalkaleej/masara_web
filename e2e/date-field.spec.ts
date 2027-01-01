import {
  AHMED,
  EVERY_BROWSER,
  expect,
  expectNoViolations,
  fillDate,
  signIn,
  test,
} from './support';

test.describe('in Arabic', { tag: EVERY_BROWSER }, () => {
  test.use({ language: 'ar' });

  for (const width of [1440, 390]) {
    test(`a birth date is typed, or picked by keyboard, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, AHMED);
      await page.goto('/students/new');
      const born = page.getByLabel('تاريخ الميلاد');
      const personal = page.locator('app-form-field').filter({ has: page.locator('#dateOfBirth') });
      const calendar = page.getByRole('dialog', { name: 'تاريخ الميلاد' });

      await fillDate(born, '2017-05-01');
      await page.keyboard.press('Tab');
      await expect(born).toHaveValue('01/05/2017');
      // The Hijri date, in Western digits.
      await expect(personal).toContainText(/5 شعبان 1438/);

      await expect(personal.getByRole('button', { name: 'فتح التقويم' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(calendar).toBeVisible();
      await expectNoViolations(page, 'the calendar', '.mat-datepicker-content');
      const box = (await calendar.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // The next day is to the left.
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      await expect(calendar).toBeHidden();
      await expect(born).toHaveValue('02/05/2017');

      await born.fill('45/45/2017');
      await page.keyboard.press('Tab');
      await expect(personal.getByRole('alert')).toContainText('اكتب تاريخًا صحيحًا');
    });
  }
});
