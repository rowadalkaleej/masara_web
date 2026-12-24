import { RoomDialog } from '@modules/education/feature-scheduling/room-dialog';
import { SchedulingSettings } from '@modules/education/feature-scheduling/scheduling-settings';
import { buttonIn, refusal, render } from '@modules/education/feature-scheduling/testing';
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
      overlap: 'يوجد يوم إجازة للفرع في أحد هذه التواريخ.',
    },
    {
      ...english,
      person: 'A teacher or specialist',
      overlap: 'The branch already has a day off on one of these dates.',
    },
  ])('asks who is off, and explains a refusal ($language)', async (texts) => {
    const { language, translations, person, overlap } = texts;
    const { el, type, submit, settle } = await render(TimeOffDialog, {
      language,
      translations,
      data: { branchId: 'ruh', kinds: ['daysOff', 'absences'] },
      api: { addTimeOff: () => throwError(() => refusal('education.days_off.overlap')) },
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
