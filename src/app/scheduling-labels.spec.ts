import { RoomDialog } from '@modules/education/feature-scheduling/room-dialog';
import { SchedulingSettings } from '@modules/education/feature-scheduling/scheduling-settings';
import {
  absence,
  buttonIn,
  nationalDay,
  oldRoom,
  refusal,
  render,
  takenByInactive,
} from '@modules/education/feature-scheduling/testing';
import { TimeOffDialog } from '@modules/education/feature-scheduling/time-off-dialog';
import { PermissionMatrix } from '@modules/identity/ui/permission-matrix';
import { of, throwError } from 'rxjs';
import arRoot from '../../public/i18n/ar.json';
import arEducation from '../../public/i18n/education/ar.json';
import enEducation from '../../public/i18n/education/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, education: arEducation } };
const english = { language: 'en' as const, translations: { ...enRoot, education: enEducation } };

/** A key without a translation would show as itself. */
const KEY = /(education|definitions|common|validation|status|permissions)\.\w/;

function keysOf(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, v]) =>
    typeof v === 'object' ? keysOf(v, `${prefix}${key}.`) : `${prefix}${key}`,
  );
}

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('branch scheduling settings, with the real translations', () => {
  it('has the same texts in both languages', () => {
    expect(keysOf(arEducation).sort()).toEqual(keysOf(enEducation).sort());
    expect(keysOf(arRoot).sort()).toEqual(keysOf(enRoot).sort());
  });

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: ['إعدادات جدولة الفرع', 'الرياض', 'الأحد', 'مدة اليوم الدراسي', 'أيام الإجازة'],
      remove: 'إزالة غياب نورة سعد، 10/01/2027',
    },
    {
      ...english,
      dir: 'ltr',
      texts: ['Branch scheduling settings', 'Riyadh', 'Sunday', 'School day length', 'Days off'],
      remove: 'Remove the absence of Noura Saad, 10/01/2027',
    },
  ])('shows the page ($language)', async ({ language, translations, dir, texts, remove }) => {
    const { el } = await render(SchedulingSettings, { language, translations });
    expect(document.documentElement.dir).toBe(dir);
    expect(el.textContent).not.toMatch(KEY);
    for (const text of texts) expect(el.textContent).toContain(text);
    expect(buttonIn(el, remove)).toBeDefined();
    for (const button of el.querySelectorAll('button')) {
      const name = button.getAttribute('aria-label') ?? button.textContent!.trim();
      expect(name).not.toBe('');
      expect(name).not.toMatch(KEY);
    }
  });

  it.each([
    {
      ...arabic,
      what: 'one day off',
      button: 'إزالة يوم الإجازة اليوم الوطني، 23/09/2026',
      message:
        'هل تريد إزالة يوم الإجازة اليوم الوطني بتاريخ 23/09/2026؟ سيداوم الفرع في أيام الدراسة كالمعتاد.',
      oneDay: true,
    },
    {
      ...arabic,
      what: 'a range of absence',
      button: 'إزالة غياب نورة سعد، 10/01/2027',
      message: 'هل تريد إزالة غياب نورة سعد من 10/01/2027 إلى 12/01/2027؟',
      oneDay: false,
    },
    {
      ...english,
      what: 'one day of absence',
      button: 'Remove the absence of Noura Saad, 10/01/2027',
      message: 'Remove the absence of Noura Saad on 10/01/2027?',
      oneDay: true,
    },
    {
      ...english,
      what: 'a range of days off',
      button: 'Remove the day off اليوم الوطني, 23/09/2026',
      message:
        'Remove the day off اليوم الوطني from 23/09/2026 to 24/09/2026? The branch then has school on its school days as usual.',
      oneDay: false,
    },
  ])('asks before removing $what, with its days ($language)', async (texts) => {
    const { language, translations, button, message, oneDay } = texts;
    const { press } = await render(SchedulingSettings, {
      language,
      translations,
      // West of UTC, where a date read as a time would be the day before.
      timeZone: 'America/New_York',
      api: {
        daysOff: () =>
          of([{ ...nationalDay, endDate: oneDay ? nationalDay.startDate : nationalDay.endDate }]),
        absences: () => of([{ ...absence, endDate: oneDay ? absence.startDate : '2027-01-12' }]),
      },
    });
    await press(button);
    const asked = document.querySelector('mat-dialog-content')!.textContent!;
    expect(asked.replace(/[\u2066-\u2069]/g, '')).toBe(message);
    // Each date is kept left to right as a whole, whatever the direction of the sentence.
    expect(asked.match(/\u2066[\d/]+\u2069/g)).toHaveLength(oneDay ? 1 : 2);
  });

  it('shows a branch without anything yet in Arabic', async () => {
    const none = () => of([]);
    const { el } = await render(SchedulingSettings, {
      ...arabic,
      api: { rooms: none, daysOff: none, absences: none },
    });
    expect(el.textContent).toContain('لا توجد غرف بعد.');
    expect(el.textContent).not.toMatch(KEY);
  });

  it.each([
    {
      ...arabic,
      person: 'معلم أو أخصائي',
      code: 'education.days_off.overlap',
      overlap: 'يوجد يوم إجازة للفرع في أحد هذه التواريخ.',
    },
    {
      ...english,
      person: 'A teacher or specialist',
      code: 'education.days_off.overlap',
      overlap: 'The branch already has a day off on one of these dates.',
    },
    {
      ...arabic,
      person: 'معلم أو أخصائي',
      code: 'iep.absences.overlap',
      overlap: 'هذا الشخص مسجّل غائبًا بالفعل في يوم أو أكثر من هذه الأيام.',
    },
    {
      ...english,
      person: 'A teacher or specialist',
      code: 'iep.absences.overlap',
      overlap: 'This person is already marked absent on one or more of these days.',
    },
  ])('asks who is off, and explains the refusal $code ($language)', async (texts) => {
    const { language, translations, person, code, overlap } = texts;
    const { el, type, submit, settle } = await render(TimeOffDialog, {
      language,
      translations,
      data: { branchId: 'ruh', kinds: ['daysOff', 'absences'] },
      api: { addTimeOff: () => throwError(() => refusal(code)) },
    });
    expect(el.querySelector('mat-radio-group')!.textContent).toContain(person);
    el.querySelector<HTMLInputElement>('input[value="daysOff"]')!.click();
    await settle();
    type('#time-off-name', 'Day');
    type('#time-off-start', '2027-01-10');
    await submit();
    expect(el.querySelector('.alert')!.textContent).toBe(overlap);
    expect(el.textContent).not.toMatch(KEY);
  });

  it.each([
    'organization.branch.inactive',
    'iep.rooms.name_taken',
    'iep.rooms.name_taken_inactive',
    'iep.rooms.not_found',
    'common.not_found',
  ])('has an Arabic message for %s', async (code) => {
    const { el, type, submit } = await render(RoomDialog, {
      ...arabic,
      data: { branchId: 'ruh' },
      api: { addRoom: () => throwError(() => refusal(code)) },
    });
    type('#room-name', 'Room');
    await submit();
    // Letters of the Arabic block, and no key.
    expect(el.querySelector('[role="alert"]')!.textContent).toMatch(/^[^a-z]*[\u0600-\u06FF]/);
  });

  it.each([
    {
      ...arabic,
      room: oldRoom,
      taken: 'توجد غرفة معطّلة في هذا الفرع بهذا الاسم.',
      offer: 'فعّلها بدلًا من إضافة غرفة جديدة.',
      // The name is of the other direction, and is kept whole.
      button: 'تفعيل \u2068Old room\u2069',
    },
    {
      ...english,
      room: { ...oldRoom, name: 'غرفة النطق' },
      taken: 'A deactivated room of this branch has this name.',
      offer: 'Activate it instead of adding a new one.',
      button: 'Activate \u2068غرفة النطق\u2069',
    },
  ])('offers the deactivated room that has the name ($language)', async (texts) => {
    const { language, translations, room, taken, offer, button } = texts;
    const { el, type, submit } = await render(RoomDialog, {
      language,
      translations,
      data: { branchId: 'ruh' },
      api: { addRoom: () => throwError(() => takenByInactive(room)) },
    });
    type('#room-name', room.name);
    await submit();
    expect(el.textContent).toContain(taken);
    expect(el.textContent).toContain(offer);
    expect(buttonIn(el, button)).toBeDefined();
    expect(el.textContent).not.toMatch(KEY);
  });

  it.each([
    { ...arabic, specialist: 'أخصائي في الفرع' },
    { ...english, specialist: 'Is a specialist in the branch' },
  ])('names the new permissions in the role matrix ($language)', async (texts) => {
    const { language, translations, specialist } = texts;
    const codes = [
      'education.branch_calendar.manage',
      'iep.rooms.manage',
      'iep.absences.manage',
      'iep.specialists.assignable',
    ];
    // Label keys as the API builds them (Identity's permission catalog).
    const catalog = codes.map((code) => {
      const [module, group] = code.split('.');
      return {
        module: code,
        labelKey: `permissions.modules.${module}`,
        groups: [
          {
            group,
            labelKey: `permissions.groups.${module}.${group}`,
            permissions: [{ code, minimumLevel: 'branch', labelKey: `permissions.${code}` }],
          },
        ],
      };
    });
    const { el } = await render(PermissionMatrix, {
      language,
      translations,
      inputs: { catalog, level: 'branch', selected: new Set(), editorPermissions: new Set(codes) },
    });
    expect(el.textContent).not.toMatch(/permissions\.\w/);
    expect(el.textContent).toContain(specialist);
  });
});
