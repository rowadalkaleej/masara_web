import { AGE_RANGES, IEP_TEMPLATES, V } from '@modules/catalog/configs/catalog-configs';
import {
  MAINTAINER,
  detailsOf,
  listItem,
  openCatalog,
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

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(catalog|definitions|common|validation|status|audit)\.\w|[{}]/;

const API = '/api/v1/catalog';
const ROUTES = [
  { path: 'catalog/age-ranges', children: definitionRoutes(AGE_RANGES) },
  { path: 'catalog/iep-templates', children: definitionRoutes(IEP_TEMPLATES) },
];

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

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: ['من الولادة', 'الولادة – 3 سنوات', 'بلا فئة', '4 سنوات و6 أشهر'],
      moved: 'النهاية الجديدة: 4 سنوات. ',
      next: 'ArrowLeft',
    },
    {
      ...english,
      dir: 'ltr',
      texts: ['from birth', 'birth to 3 years', 'No range', '4 years and 6 months'],
      moved: 'New end: 4 years. ',
      next: 'ArrowRight',
    },
  ])('show the ruler ($language)', async ({ language, translations, dir, texts, moved, next }) => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, MAINTAINER, {
      language,
      translations,
    });
    const range = (id: string, startMonths: number, endMonths: number) =>
      listItem(id, 'age_range', { attributes: { startMonths, endMonths } });
    page.http
      .expectOne((r) => r.url === `${API}/age-ranges`)
      .flush({
        items: [range('r1', 0, 36), range('r2', 54, 72)],
        page: 1,
        pageSize: 100,
        totalCount: 2,
      });
    await page.tick();
    page.http.expectOne(`${API}/age-ranges/r1/links`).flush({ kinds: [] });
    page.http.expectOne(`${API}/age-ranges/r1/usage`).flush([]);
    await page.tick();
    expect(document.documentElement.dir).toBe(dir);
    for (const text of texts) expect(page.el.textContent).toContain(text);

    page.type('end', '48');
    expect(page.el.querySelector('#end-effect')!.textContent).toContain(moved);
    page.type('end', '60');
    expect(page.el.querySelector('.error')!.textContent).toContain(
      language === 'ar' ? 'r2 ar' : 'r2 en',
    );
    expect(page.el.textContent).not.toMatch(RAW);

    page.el
      .querySelector('#range-r1')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: next, bubbles: true }));
    await page.tick();
    expect(page.el.querySelector('[aria-pressed="true"]')!.id).toBe('range-r2');
  });

  it.each([
    {
      ...arabic,
      sentences: [
        'يناسب: كل الأعمار.',
        'مدة الخطة: شهران.',
        'فترة التنبيه قبل تاريخ الانتهاء: 14 يومًا، وفترة السماح بعده: يوم.',
        'دور الأسرة: مطلوب قبل التفعيل.',
        'خلال: 3 جلسات (متتالية).',
        'مراجعة: متوقف.',
        'يرى ولي الأمر في البداية: الخدمات والتقدم.',
      ],
    },
    {
      ...english,
      sentences: [
        'It suits: All ages.',
        'Length of the IEP: 2 months.',
        'The notice period before the end date is 14 days, and the grace period after it is 1 day.',
        'The family role is required before activation.',
        'reached in 3 sessions in a row.',
        'needs review: off.',
        'At first, the guardian sees: services and progress.',
      ],
    },
  ])('show a template as sentences ($language)', async ({ language, translations, sentences }) => {
    const page = await openCatalog('/catalog/iep-templates/t1', ROUTES, MAINTAINER, {
      language,
      translations,
    });
    page.http.expectOne(`${API}/iep-templates/offered`).flush([]);
    page.http.expectOne(`${API}/iep-templates/t1`).flush(
      detailsOf('t1', 'iep_template', {
        attributes: {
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
        },
      }),
    );
    await page.tick();
    const shown = [...page.el.querySelectorAll('.sentence')]
      .map((s) => s.textContent!.replace(/\s+/g, ' ').replace(/ (?=[.,،])/g, ''))
      .join('\n');
    for (const sentence of sentences) expect(shown).toContain(sentence);

    // Every editor has its texts too.
    for (const value of page.el.querySelectorAll<HTMLElement>('.value')) {
      value.click();
      await page.tick();
      expect(page.el.textContent).not.toMatch(RAW);
      expect(value.getAttribute('aria-label')).not.toMatch(RAW);
    }
  });
});
