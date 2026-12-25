import { TestBed } from '@angular/core/testing';
import { BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { educationRoutes } from '@modules/education/education.routes';
import arRoot from '../../public/i18n/ar.json';
import arEducation from '../../public/i18n/education/ar.json';
import enEducation from '../../public/i18n/education/en.json';
import enRoot from '../../public/i18n/en.json';

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(education|definitions|common|profile|status)\.\w|[{}]/;

const PERMISSIONS = [
  'education.structure.view',
  'education.teachers.view',
  'education.teachers.manage',
];
const omar = {
  userId: 'u2',
  fullName: 'عمر علي',
  fullNameEn: 'Omar Ali',
  email: 'omar@example.test',
  employeeCode: null,
  specializations: [],
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the specialists page, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it.each([
    {
      language: 'ar' as const,
      dir: 'rtl',
      translations: { ...arRoot, education: arEducation },
      title: 'الأخصائيون',
      texts: ['الرقم الوظيفي', 'التخصصات', 'لا يوجد تخصص مسجل', 'عمر علي'],
      edit: 'تعديل تخصصات عمر علي',
      dialogTitle: 'تعديل التخصصات',
    },
    {
      language: 'en' as const,
      dir: 'ltr',
      translations: { ...enRoot, education: enEducation },
      title: 'Specialists',
      texts: ['Employee code', 'Specializations', 'No specialization recorded', 'Omar Ali'],
      edit: 'Edit the specializations of Omar Ali',
      dialogTitle: 'Edit specializations',
    },
  ])('have every text ($language)', async ({ language, translations, ...given }) => {
    const { el, requestTo, tick } = await openCatalog(
      '/education/specialists',
      [{ path: 'education', children: educationRoutes }],
      PERMISSIONS,
      { language, translations },
    );
    TestBed.inject(BranchContextService).replace({
      userId: 'me',
      branches: [
        { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true, roles: [] },
      ],
      activeBranchId: 'ruh',
    });
    await tick();
    (await requestTo('/api/v1/education/branches/ruh/specialists')).flush({
      items: [omar],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    await tick();
    expect(document.documentElement.dir).toBe(given.dir);
    expect(el.querySelector('h1')!.textContent).toContain(given.title);
    for (const text of given.texts) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);

    const button = el.querySelector<HTMLButtonElement>('tr.mat-mdc-row button')!;
    expect(button.getAttribute('aria-label')).toBe(given.edit);
    button.click();
    await tick();
    const dialog = document.querySelector('app-specialist-dialog')!;
    expect(dialog.querySelector('h2')!.textContent).toContain(given.dialogTitle);
    expect(dialog.textContent).not.toMatch(RAW);
  });
});
