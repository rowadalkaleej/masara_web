import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { MAINTAINER, detailsOf, openCatalog, summary } from '@modules/catalog/testing/open-catalog';
import arRoot from '../../public/i18n/ar.json';
import arCatalog from '../../public/i18n/catalog/ar.json';
import enCatalog from '../../public/i18n/catalog/en.json';
import enRoot from '../../public/i18n/en.json';

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(catalog|definitions|common|validation|status|audit)\.\w|[{}]/;
const LOAD = '/api/v1/catalog/checklists/c1/load';

/** Every code the API can give about a file, with a column it can be about. */
const ERRORS = [
  [null, null, 'catalog.checklist_file.not_xlsx'],
  [null, null, 'catalog.checklist_file.too_large'],
  [null, null, 'catalog.checklist_file.no_items'],
  [null, null, 'catalog.checklist_file.too_many_items'],
  [1, 'goalEn', 'catalog.checklist_file.column_expected'],
  [2, null, 'catalog.checklist_file.outside_template'],
  [2, 'sectionAr', 'validation.required'],
  [2, 'sectionEn', 'validation.too_long'],
  [2, 'ageRange', 'catalog.checklist_file.age_range_invalid'],
  [2, 'ageRange', 'validation.out_of_range'],
  [2, 'itemAr', 'catalog.checklist_file.duplicate_item'],
  [2, 'itemAr', 'catalog.skill_items.name_taken'],
  [2, 'itemAr', 'catalog.checklists.other_discipline'],
  [2, 'itemEn', 'validation.invalid'],
  [2, 'skillArea', 'catalog.checklist_file.skill_area_unknown'],
  [2, 'skillArea', 'catalog.checklist_file.ambiguous'],
  [2, 'skillArea', 'catalog.checklist_file.academic_goal'],
  [2, 'skillArea', 'validation.reference_not_found'],
  [2, 'goalAr', 'validation.not_allowed'],
  [2, 'goalEn', 'catalog.checklist_file.goal_english_differs'],
  [2, 'strategy', 'catalog.checklist_file.strategy_unknown'],
  [2, 'strategy', 'validation.reference_inactive'],
  [2, 'homeActivityAr', 'validation.too_long'],
  [2, 'homeActivityEn', 'validation.too_long'],
] as const;
const NOTICES = [
  [2, 'itemEn', 'catalog.checklist_file.english_missing'],
  [2, 'ageRange', 'catalog.checklist_file.no_age_range'],
] as const;
const problems = (list: readonly (readonly [number | null, string | null, string])[]) =>
  list.map(([row, column, code]) => ({ row, column, code, detail: '' }));

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('Loading a checklist from a file, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it.each([
    {
      language: 'ar' as const,
      translations: { ...arRoot, catalog: arCatalog },
      texts: [
        'ينشئ الاستيراد الإصدار 3. تبقى الإصدارات السابقة كما هي، ومنها الإصدار 2.',
        'لا يوجد في الدليل محور مهارات بهذا الاسم أو الرمز.',
        'الهدف العام (إنجليزي)',
        'يعطي صف سابق هذا الهدف العام نصًا إنجليزيًا مختلفًا.',
        'النشاط المنزلي (عربي)',
        'استخدم 200 حرفًا على الأكثر.',
        'استخدم 2000 حرفًا على الأكثر.',
        `عدد الأخطاء: ${ERRORS.length}.`,
      ],
    },
    {
      language: 'en' as const,
      translations: { ...enRoot, catalog: enCatalog },
      texts: [
        'Loading a file creates version 3. Earlier versions stay as they are, version 2 among them.',
        'The catalog has no skill area with this name or code.',
        'A row above gives this goal another English text.',
        'Home activity (Arabic)',
        `Errors: ${ERRORS.length}.`,
      ],
    },
  ])(
    'names every error and every column ($language)',
    async ({ language, translations, texts }) => {
      const page = await openCatalog(
        '/catalog/checklists/c1/load',
        [{ path: 'catalog', children: catalogRoutes }],
        MAINTAINER,
        { language, translations },
      );
      page.http.expectOne('/api/v1/catalog/checklists/c1').flush({
        ...detailsOf('c1', 'checklist', {
          attributes: {
            discipline: 'slt',
            masteryRule: { percent: 80, sessions: 3, consecutive: true },
          },
          references: { discipline: [summary('slt', 'discipline')] },
        }),
        currentVersion: 2,
        currentVersionIsUsed: false,
        sections: [],
      });
      await page.tick();
      expect(page.el.textContent).not.toMatch(RAW);

      const input = page.el.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [new File(['x'], 'speech.xlsx')] });
      input.dispatchEvent(new Event('change'));
      await page.tick();
      expect(page.el.textContent).not.toMatch(RAW);
      page.http.expectOne(`${LOAD}/preview`).flush({
        canConfirm: false,
        rows: [
          {
            row: 2,
            section: { ar: 'الاستماع', en: 'Listening' },
            ageRangeText: null,
            ageFromMonths: null,
            ageToMonths: null,
            item: null,
            skillAreaText: 'Speach',
            skillArea: null,
            goal: null,
            strategyText: null,
            strategy: null,
            homeActivity: null,
          },
        ],
        errors: problems(ERRORS),
        notices: problems(NOTICES),
      });
      await page.tick();
      const shown = page.el.textContent!.replace(/\s+/g, ' ');
      expect(shown).not.toMatch(RAW);
      for (const text of texts) expect(shown).toContain(text);
      for (const label of page.el.querySelectorAll('[aria-label]')) {
        expect(label.getAttribute('aria-label')).not.toMatch(RAW);
      }
    },
  );

  it('has a text for everything else it can say, in both languages', () => {
    const { load, ...rest } = arCatalog.checklists;
    expect(Object.keys(load).sort()).toEqual(Object.keys(enCatalog.checklists.load).sort());
    expect(Object.keys(load.status)).toEqual(Object.keys(enCatalog.checklists.load.status));
    expect(rest).toBeTruthy();
    for (const errors of [arCatalog.errors, enCatalog.errors]) {
      expect(errors.checklists.file_has_errors).toBeTruthy();
    }
  });
});
