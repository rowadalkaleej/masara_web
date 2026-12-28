import { AGE_RANGES, IEP_TEMPLATES, V } from '@modules/catalog/configs/catalog-configs';
import {
  MAINTAINER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '@modules/catalog/testing/open-catalog';
import { GUARDIAN_PARTS } from '@modules/iep/data-access/models';
import { definitionRoutes } from '@shared';
import arRoot from '../../public/i18n/ar.json';
import arCatalog from '../../public/i18n/catalog/ar.json';
import enCatalog from '../../public/i18n/catalog/en.json';
import enRoot from '../../public/i18n/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, catalog: arCatalog } };
const english = { language: 'en' as const, translations: { ...enRoot, catalog: enCatalog } };

/** A key without a translation would show as itself, and a text without its value as a mark. */
const RAW = /(catalog|definitions|common|validation|status|audit)\.\w|[{}]/;

const API = '/api/v1/catalog';
const ROUTES = [
  { path: 'catalog/age-ranges', children: definitionRoutes(AGE_RANGES) },
  { path: 'catalog/iep-templates', children: definitionRoutes(IEP_TEMPLATES) },
];

const range = (id: string, startMonths: number, endMonths: number) =>
  listItem(id, 'age_range', { attributes: { startMonths, endMonths } });
const RANGES = [range('r1', 0, 36), range('r2', 54, 72), range('r3', 72, 144)];
const TEMPLATE = {
  length: 'Months',
  lengthMonths: 2,
  noticeDays: 14,
  graceDays: 1,
  behaviourPlan: 'Hidden',
  transitionPlan: 'Shown',
  familyRole: 'Required',
  consultation: 'Hidden',
  followUpCheckDays: 28,
  daysWithoutSession: 21,
  masteryRule: { sessions: 3, consecutive: true },
  guardianSees: ['Services', 'Progress'],
};
const NO_LINKS = { defaultTemplateId: null, kinds: [] };

type Page = Awaited<ReturnType<typeof openCatalog>>;
const list = (page: Page, segment: string, items: object[]) =>
  page.http
    .expectOne((r) => r.url === `${API}/${segment}`)
    .flush({ items, page: 1, pageSize: 100, totalCount: items.length });
const press = async (page: Page, text: string) => {
  [...page.el.querySelectorAll<HTMLElement>('button')]
    .find((b) => (b.getAttribute('aria-label') ?? b.textContent!).includes(text))!
    .click();
  await page.tick();
};
const plain = (text: string | null) => text!.replace(/\s+/g, ' ').trim();

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('Age ranges and IEP templates, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it('offer the same parts for the guardian as an IEP does, each with a name in both languages', () => {
    expect(V.guardianParts).toEqual(GUARDIAN_PARTS);
    for (const { values } of [arCatalog, enCatalog]) {
      expect(Object.keys(values.guardianParts)).toEqual(GUARDIAN_PARTS);
    }
    for (const { guardianParts } of [arIep, enIep]) {
      expect(Object.keys(guardianParts)).toEqual(GUARDIAN_PARTS);
    }
  });

  it('call the settings of a template what an IEP calls them', () => {
    for (const [catalog, iep] of [
      [arCatalog, arIep],
      [enCatalog, enIep],
    ] as const) {
      const { whenToUse, ageRanges, ...settings } = catalog.iepTemplates.settings;
      expect(whenToUse).toBe(iep.setUp.whenToUse);
      expect(iep.settings).toMatchObject(settings);
      // The history shows bare numbers, so there the unit may follow the name.
      const fields: Record<string, string> = catalog.fields;
      for (const [key, name] of Object.entries({ ...settings, whenToUse, ageRanges })) {
        expect(fields[key].replace(/ \([^)]+\)$/, '')).toBe(name);
      }
      expect(iep.settingsCard.groups).toMatchObject(catalog.iepTemplates.groups);
    }
  });

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      ages: 'الولادة – 3 سنوات',
      gap: 'لا فئة للأعمار: 3 سنوات – 4 سنوات و6 أشهر.',
      open: 'عرض التفاصيل r1 ar',
      moved: 'ستبدأ «r3 ar» من عمر 7 سنوات.',
      other: 'r1 ar',
    },
    {
      ...english,
      dir: 'ltr',
      ages: 'birth to 3 years',
      gap: 'No range for the ages 3 years to 4 years and 6 months.',
      open: 'View details r1 en',
      moved: '"r3 en" will start at 7 years.',
      other: 'r1 en',
    },
  ])('show the Age ranges ($language)', async (given) => {
    const { dir, ages, gap, open, moved, other, ...translated } = given;
    const page = await openCatalog('/catalog/age-ranges', ROUTES, MAINTAINER, translated);
    list(page, 'age-ranges', RANGES);
    for (const { id } of RANGES) {
      page.http.expectOne(`${API}/age-ranges/${id}/links`).flush(NO_LINKS);
    }
    await page.tick();
    expect(document.documentElement.dir).toBe(dir);
    const rows = [...page.el.querySelectorAll('.cards > li')];
    expect(rows[0].textContent).toContain(ages);
    expect(plain(rows[0].querySelector('a')!.textContent)).toBe(open);
    expect(plain(rows[1].textContent)).toBe(gap);
    expect(page.el.textContent).not.toMatch(RAW);

    await page.harness.navigateByUrl('/catalog/age-ranges/r2');
    await page.tick();
    page.http
      .expectOne(`${API}/age-ranges/r2`)
      .flush(detailsOf('r2', 'age_range', { attributes: { startMonths: 54, endMonths: 72 } }));
    page.http.expectOne(`${API}/age-ranges/r2/links`).flush(NO_LINKS);
    list(page, 'age-ranges', RANGES);
    await page.tick();
    page.http.expectOne(`${API}/age-ranges/r2/usage`).flush([]);
    await page.tick();
    expect(page.el.textContent).not.toMatch(RAW);

    await press(page, translated.translations.definitions.actions.edit);
    const effect = () => plain(page.el.querySelector('#ages-effect')!.textContent);
    page.type('attr-endMonths', '84');
    expect(effect()).toContain(moved);
    page.type('attr-startMonths', '30');
    expect(effect()).toContain(other);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      settings: [
        'المدة: شهران',
        'فترة التنبيه قبل النهاية: 14 يومًا',
        'فترة السماح بعد النهاية: يوم',
        'يرى في البداية: الخدمات والتقدم',
        'قاعدة الإتقان: 3 جلسات (متتالية)',
        'المراجعة بعد جلسات بلا تحسّن: متوقف',
        'دور الأسرة: مطلوب قبل التفعيل',
      ],
      makeDefault: 'اجعله الافتراضي لفئة «r1 ar»',
      note: 'تعديله يغيّر الخطط الجديدة فقط.',
    },
    {
      ...english,
      settings: [
        'Length: 2 months',
        'Notice period before the end: 14 days',
        'Grace period after the end: 1 day',
        'Sees at first: Services and Progress',
        'Mastery rule: 3 sessions in a row',
        'Review after sessions without improvement: Off',
        'Family role: Required before activation',
      ],
      makeDefault: 'Make default for "r1 en"',
      note: 'Editing it changes new IEPs only.',
    },
  ])('show a template ($language)', async (given) => {
    const { settings, makeDefault, note, ...translated } = given;
    const page = await openCatalog('/catalog/iep-templates/t1', ROUTES, MAINTAINER, translated);
    page.http.expectOne(`${API}/iep-templates/offered`).flush([]);
    page.http.expectOne(`${API}/iep-templates/t1`).flush(
      detailsOf('t1', 'iep_template', {
        attributes: TEMPLATE,
        links: { ageRanges: [summary('r1', 'age_range')] },
      }),
    );
    await page.tick();
    const shown = [...page.el.querySelectorAll('dt')].map(
      (dt) => `${plain(dt.textContent)}: ${plain(dt.nextElementSibling!.textContent)}`,
    );
    for (const setting of settings) expect(shown).toContain(setting);
    expect(page.el.textContent).toContain(makeDefault);
    expect(page.el.textContent).toContain(note);
    expect(page.el.textContent).not.toMatch(RAW);

    await press(page, translated.translations.definitions.actions.edit);
    expect(page.el.querySelector('#attr-graceDays')).not.toBeNull();
    expect(page.el.textContent).not.toMatch(RAW);
    // The form calls everything what the page called it. Only the number of months has no place of its own there.
    const read = [...shown].map((s) => s.split(': ')[0]);
    const asked = [...page.el.querySelectorAll('.editor label.label')].map((l) =>
      plain(l.textContent).replace(/ \*$/, ''),
    );
    const { lengthMonths } = translated.translations.catalog.iepTemplates.settings;
    expect(asked.filter((name) => name !== lengthMonths)).toEqual(read);
  });

  it.each([
    { ...arabic, facts: ['r1 ar', 'شهران', 'دور الأسرة وخطة الانتقال'], mark: 'الافتراضي r1 ar' },
    {
      ...english,
      facts: ['r1 en', '2 months', 'Family role and Transition plan'],
      mark: 'Default r1 en',
    },
  ])('show the templates ($language)', async ({ facts, mark, ...translated }) => {
    const page = await openCatalog('/catalog/iep-templates', ROUTES, MAINTAINER, translated);
    list(page, 'iep-templates', [
      listItem('t1', 'iep_template', {
        attributes: TEMPLATE,
        links: { ageRanges: [summary('r1', 'age_range')] },
        isReviewed: true,
      }),
    ]);
    list(page, 'age-ranges', RANGES);
    page.http
      .expectOne(`${API}/iep-templates/offered`)
      .flush([{ id: 't1', isStandard: false, defaultOf: ['r1'] }]);
    await page.tick();
    expect([...page.el.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual(facts);
    expect(plain(page.el.querySelector('.marks')!.textContent)).toBe(mark);
    expect(page.el.textContent).not.toMatch(RAW);
  });
});
