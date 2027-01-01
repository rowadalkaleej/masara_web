import type { Page } from '@playwright/test';
import { faults } from './design-faults';
import { overflow } from './diagnosis/guardian-support';
import { newPhone } from './iep/session-support';
import {
  AHMED,
  ApiAs,
  EVERY_BROWSER,
  applicant,
  demoPassword,
  expect,
  fillDate,
  openMainMenu,
  signIn,
  test,
} from './support';

/** A page that has just opened may still be without its texts, or move. What is wrong with it stays. */
async function expectNoFaults(page: Page, when?: string): Promise<void> {
  await expect.poll(() => faults(page), when).toEqual([]);
}

/** The pages that everybody uses first, in each browser and in both languages. */
for (const { language, dir, texts } of [
  {
    language: 'ar',
    dir: 'rtl',
    texts: {
      home: 'الرئيسية',
      users: 'المستخدمون',
      search: 'ابحث بالاسم أو البريد الإلكتروني',
      status: 'الحالة',
      inactive: 'غير نشط',
      students: 'الطلاب',
      personal: 'البيانات الشخصية',
      born: 'تاريخ الميلاد',
      edit: 'تعديل',
      cancel: 'إلغاء',
      save: 'حفظ',
      family: 'الأسرة',
      add: 'إضافة ولي أمر',
      newParent: 'ولي أمر جديد',
      issued: 'تاريخ إصدار الهوية',
      openCalendar: 'فتح التقويم',
      march: /^مارس 2024/,
      day: '12 مارس 2024',
    },
  },
  {
    language: 'en',
    dir: 'ltr',
    texts: {
      home: 'Home',
      users: 'Users',
      search: 'Search by name or email',
      status: 'Status',
      inactive: 'Inactive',
      students: 'Students',
      personal: 'Personal',
      born: 'Date of birth',
      edit: 'Edit',
      cancel: 'Cancel',
      save: 'Save',
      family: 'Family',
      add: 'Add parent or guardian',
      newParent: 'New parent',
      issued: 'ID issue date',
      openCalendar: 'Open calendar',
      march: /^MARCH 2024/i,
      day: '12 March 2024',
    },
  },
] as const) {
  test.describe(`the main pages in ${language}`, { tag: EVERY_BROWSER }, () => {
    test.use({ language });

    test('signing in leads to the home page, and a reload keeps the person signed in', async ({
      page,
    }) => {
      await page.goto('/auth/sign-in');
      await expect(page.locator('html')).toHaveAttribute('dir', dir);
      await page.locator('#email').fill(AHMED);
      await page.locator('#password').fill(demoPassword());
      await page.locator('#password').press('Enter');
      await expect(page).toHaveURL(/\/home$/);

      await page.reload();
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Ahmed');
      await expect(page.getByRole('table').first()).toContainText('RUH');
      await expectNoFaults(page);
      const menu = await openMainMenu(page);
      await expect(menu.getByRole('link', { name: texts.home, exact: true })).toBeVisible();
      await expectNoFaults(page, 'with the main menu');
    });

    test('a list is searched and filtered', async ({ page }) => {
      await signIn(page, AHMED);
      await (
        await openMainMenu(page)
      )
        .getByRole('link', { name: texts.users, exact: true })
        .click();
      const rows = page.getByRole('row').filter({ has: page.getByRole('cell') });
      await expect(rows.nth(1)).toBeVisible();
      await expectNoFaults(page);

      await page.getByPlaceholder(texts.search).fill('sara@demo');
      await expect(rows).toHaveCount(1);
      await expect(rows).toContainText('Sara Al-Qahtani');
      await page.getByRole('combobox', { name: texts.status }).click();
      // eslint-disable-next-line no-restricted-syntax -- its choices are there from the start
      await page.getByRole('option', { name: texts.inactive, exact: true }).click();
      await expect(page).toHaveURL(/status=/);
      await expect(page.getByText('Sara Al-Qahtani')).toHaveCount(0);
      await expectNoFaults(page, 'without a match');
    });

    test('the file of a student is read as text and changed in a form', async ({
      page,
      request,
    }) => {
      const studentId = await applicant(await ApiAs.signIn(request, AHMED), `MainFile${language}`);
      await signIn(page, AHMED);
      await page.goto(`/students/${studentId}`);
      await page.getByRole('tab', { name: texts.personal, exact: true }).click();
      const personal = page.locator('app-file-personal');
      await expect(personal.getByText('10/03/2016')).toBeVisible();
      await expectNoFaults(page, 'as text');

      await personal.getByRole('button', { name: texts.edit, exact: true }).click();
      await expect(personal.locator('#nameAr-first')).toBeFocused();
      // Both stay in reach, above the end of the form.
      for (const name of [texts.save, texts.cancel]) {
        await expect(personal.getByRole('button', { name, exact: true })).toBeInViewport({
          ratio: 1,
        });
      }
      await expect(personal.getByLabel(texts.born)).toHaveValue('10/03/2016');
      await expectNoFaults(page, 'as a form');

      // The list of the sections stays in view too, and leads to one that it does not cover.
      const sections = page.locator('app-section-list nav').getByRole('button');
      await sections.nth(2).click();
      await expect(sections.nth(2)).toHaveAttribute('aria-current', 'true');
      await expect(sections.nth(2)).toBeInViewport({ ratio: 1 });
      const isFree = () =>
        page.evaluate(() => {
          const title = document.activeElement!;
          const { x, y, width, height } = title.getBoundingClientRect();
          return (
            title.matches('h2, h3') &&
            title.contains(document.elementFromPoint(x + width / 2, y + height / 2))
          );
        });
      await expect.poll(isFree).toBe(true);
    });

    test('a dialog takes a date, typed and from the calendar, and gives the focus back', async ({
      page,
      request,
    }) => {
      const studentId = await applicant(await ApiAs.signIn(request, AHMED), `MainDate${language}`);
      await signIn(page, AHMED);
      await page.goto(`/students/${studentId}`);
      await page.getByRole('tab', { name: texts.family, exact: true }).click();
      const add = page.getByRole('button', { name: texts.add });
      await add.click();
      const dialog = page.getByRole('dialog', { name: texts.add });
      await dialog.getByRole('button', { name: texts.newParent }).click();
      const issued = dialog.getByLabel(texts.issued);
      await fillDate(issued, '2024-03-05');
      const field = dialog.locator('app-date-field').filter({ has: page.getByLabel(texts.issued) });
      await field.getByRole('button', { name: texts.openCalendar }).click();
      await expect(issued).toHaveValue('05/03/2024');

      const calendar = page.getByRole('dialog', { name: texts.issued });
      await expect(calendar.getByRole('button', { name: texts.march })).toBeVisible();
      await expectNoFaults(page);
      const box = (await calendar.boundingBox())!;
      const window = page.viewportSize()!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(window.width);
      expect(box.y + box.height).toBeLessThanOrEqual(window.height);
      await calendar.getByRole('button', { name: texts.day }).click();
      await expect(calendar).toBeHidden();
      await expect(issued).toHaveValue('12/03/2024');

      await dialog.getByRole('button', { name: texts.cancel, exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(add).toBeFocused();
    });
  });
}

// Firefox on a phone makes the page four times as wide when something stands outside it at the side.
test('a page in Arabic is as wide as a phone', { tag: EVERY_BROWSER }, async ({ browser }) => {
  const phone = await newPhone(browser, 'ar');
  await signIn(phone, AHMED);
  await expect(phone.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await overflow(phone)).toBe(0);
  await phone.context().close();
});
