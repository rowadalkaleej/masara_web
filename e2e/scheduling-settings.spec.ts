import { Page } from '@playwright/test';
import { faults } from './design-faults';
import {
  HESSA,
  MOHAMED_NAME,
  expect,
  fillDate,
  openedDialog,
  run,
  searchIn,
  signIn,
  test,
} from './support';

// Branch scheduling settings (masara_docs#150), as the Supervisor of Riyadh. Mohamed is a specialist there.

const TEXTS = {
  en: {
    title: 'Branch scheduling settings',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    active: 'Active',
    inactive: 'Inactive',
    rooms: 'Rooms',
    addRoom: 'Add room',
    roomName: 'Room name',
    roomAdded: 'Room added.',
    deactivate: 'Deactivate',
    deactivateRoom: 'Deactivate room',
    deactivateQuestion: 'It can no longer be chosen, and it still shows where it was already used.',
    roomDeactivated: 'Room deactivated.',
    nameTaken: 'A deactivated room of this branch has this name.',
    activateInstead: 'Activate it instead of adding a new one.',
    activate: 'Activate',
    roomActivated: 'Room activated.',
    absences: 'Absences',
    addTimeOff: 'Absence or day off',
    onePerson: 'A teacher or specialist (absence)',
    wholeBranch: 'The whole branch (day off)',
    bothNames: ['Name (Arabic)', 'Name (English)'],
    person: 'Teacher or specialist',
    firstDay: 'First day',
    absenceAdded: 'Absence added.',
    alreadyAbsent: 'This person is already marked absent on one or more of these days.',
    removeAbsence: 'Remove absence',
    removeQuestion: 'Remove the absence of',
    remove: 'Remove',
    absenceRemoved: 'Absence removed.',
  },
  ar: {
    title: 'إعدادات جدولة الفرع',
    save: 'حفظ',
    cancel: 'إلغاء',
    close: 'إغلاق',
    active: 'نشط',
    inactive: 'غير نشط',
    rooms: 'الغرف',
    addRoom: 'إضافة غرفة',
    roomName: 'اسم الغرفة',
    roomAdded: 'تمت إضافة الغرفة.',
    deactivate: 'تعطيل',
    deactivateRoom: 'تعطيل الغرفة',
    deactivateQuestion: 'لن يمكن اختيارها بعد ذلك، وستبقى ظاهرة حيث استُخدمت من قبل.',
    roomDeactivated: 'تم تعطيل الغرفة.',
    nameTaken: 'توجد غرفة معطّلة في هذا الفرع بهذا الاسم.',
    activateInstead: 'فعّلها بدلًا من إضافة غرفة جديدة.',
    activate: 'تفعيل',
    roomActivated: 'تم تفعيل الغرفة.',
    absences: 'الغياب',
    addTimeOff: 'غياب أو يوم إجازة',
    onePerson: 'معلم أو أخصائي (غياب)',
    wholeBranch: 'الفرع كله (يوم إجازة)',
    bothNames: ['الاسم (عربي)', 'الاسم (إنجليزي)'],
    person: 'المعلم أو الأخصائي',
    firstDay: 'أول يوم',
    absenceAdded: 'تم تسجيل الغياب.',
    alreadyAbsent: 'هذا الشخص مسجّل غائبًا بالفعل في يوم أو أكثر من هذه الأيام.',
    removeAbsence: 'إزالة الغياب',
    removeQuestion: 'هل تريد إزالة غياب',
    remove: 'إزالة',
    absenceRemoved: 'تمت إزالة الغياب.',
  },
} as const;

/**
 * A day of this run (`yyyy-MM-dd`), another one for each language. It moves on every second, so an absence that a failed
 * run left behind is not in the way of the next run.
 */
function dayOf(language: keyof typeof TEXTS): string {
  const pair = Math.floor(parseInt(run, 36) / 1000) % 500_000;
  const day = 1 + pair * 2 + (language === 'ar' ? 1 : 0);
  return new Date(Date.UTC(2100, 0, day)).toISOString().slice(0, 10);
}

for (const language of ['en', 'ar'] as const) {
  const t = TEXTS[language];

  /** Messages wait for each other, so each one is closed for the next. */
  const expectMessage = async (page: Page, text: string) => {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: t.close, exact: true }).click();
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  };

  test.describe(`branch scheduling settings (${language})`, () => {
    test.use({ language });

    test.beforeEach(async ({ page }) => {
      await signIn(page, HESSA);
      await page.goto('/education/scheduling-settings');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
    });

    test('the page and its dialogs keep the design rules', async ({ page }) => {
      const dialog = page.getByRole('dialog');
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        // The page needs a moment to take its other form.
        await expect.poll(() => faults(page), `the page at ${width} px`).toEqual([]);
        for (const name of [t.addRoom, t.addTimeOff]) {
          await page.getByRole('button', { name }).click();
          await expect(dialog.getByRole('heading')).toHaveText(name);
          expect(await faults(page), `${name} at ${width} px`).toEqual([]);
          if (name === t.addTimeOff) {
            await dialog.getByRole('radio', { name: t.wholeBranch }).check();
            for (const field of t.bothNames) await expect(dialog.getByLabel(field)).toBeVisible();
            expect(await faults(page), `a day off at ${width} px`).toEqual([]);
          }
          await dialog.getByRole('button', { name: t.cancel }).click();
          await expect(dialog).toHaveCount(0);
        }
      }
    });

    test('a deactivated Room is activated again instead of added twice', async ({ page }) => {
      const room = `Room ${language} ${run}`;
      const card = page.getByRole('region', { name: t.rooms, exact: true });
      const row = card.getByRole('row').filter({ hasText: room });
      const dialog = page.getByRole('dialog');
      const add = async () => {
        await card.getByRole('button', { name: t.addRoom }).click();
        await openedDialog(page);
        await dialog.getByRole('textbox', { name: t.roomName }).fill(room);
        await dialog.getByRole('button', { name: t.save, exact: true }).click();
      };

      await add();
      await expectMessage(page, t.roomAdded);
      // Exact: in both languages the word for active is part of the one for inactive.
      await expect(row.getByRole('cell', { name: t.active, exact: true })).toBeVisible();

      await row.getByRole('button', { name: `${t.deactivate} ${room}`, exact: true }).click();
      await expect(dialog.getByRole('heading')).toHaveText(t.deactivateRoom);
      await expect(dialog).toContainText(room);
      await expect(dialog).toContainText(t.deactivateQuestion);
      await dialog.getByRole('button', { name: t.deactivateRoom, exact: true }).click();
      await expectMessage(page, t.roomDeactivated);
      await expect(row.getByRole('cell', { name: t.inactive, exact: true })).toBeVisible();

      await add();
      await expect(dialog.getByRole('alert')).toContainText([t.nameTaken, t.activateInstead]);
      // The name is between invisible characters that keep its direction.
      await dialog.getByRole('button', { name: new RegExp(`^${t.activate} .?${room}`) }).click();
      await expectMessage(page, t.roomActivated);
      await expect(dialog).toHaveCount(0);
      await expect(row.getByRole('cell', { name: t.active, exact: true })).toBeVisible();
      await expect(row).toHaveCount(1);
    });

    test('a person is marked absent once on a day', async ({ page }) => {
      const day = dayOf(language);
      const shown = day.split('-').reverse().join('/');
      const card = page.getByRole('region', { name: t.absences, exact: true });
      const row = card.getByRole('row').filter({ hasText: shown });
      const dialog = page.getByRole('dialog');
      const add = async () => {
        await page.getByRole('button', { name: t.addTimeOff }).click();
        await openedDialog(page);
        await dialog.getByRole('radio', { name: t.onePerson }).check();
        await searchIn(dialog.getByRole('combobox', { name: t.person }), MOHAMED_NAME);
        await page.getByRole('option', { name: MOHAMED_NAME, exact: true }).click();
        await fillDate(dialog.getByLabel(t.firstDay), day);
        await dialog.getByRole('button', { name: t.save, exact: true }).click();
      };

      await add();
      await expectMessage(page, t.absenceAdded);
      // The first and the last day are the same.
      await expect(row.getByRole('cell')).toContainText([MOHAMED_NAME, shown, shown, '']);

      await add();
      await expect(dialog.getByRole('alert')).toHaveText(t.alreadyAbsent);
      await dialog.getByRole('button', { name: t.cancel, exact: true }).click();
      await expect(dialog).toHaveCount(0);

      // A refusal does not read the list again, so only a new page shows what was saved.
      await page.reload();
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(MOHAMED_NAME);

      await row.getByRole('button').click();
      await expect(dialog.getByRole('heading')).toHaveText(t.removeAbsence);
      await expect(dialog).toContainText(
        new RegExp(`${t.removeQuestion} .?${MOHAMED_NAME}.? .* .?${shown}`),
      );
      await dialog.getByRole('button', { name: t.remove, exact: true }).click();
      await expectMessage(page, t.absenceRemoved);
      await expect(row).toHaveCount(0);
    });
  });
}
