import {
  ASSISTIVE_TOOLS,
  DISCIPLINES,
  IEP_TEMPLATES,
  MEASUREMENT_METHODS,
  MEDICAL_CATEGORIES,
  MEDICAL_DIAGNOSES,
  SKILL_AREAS,
  SKILL_ITEMS,
  TOOLS,
} from '@modules/catalog/configs/catalog-configs';
import { MAINTAINER, detailsOf, openCatalog } from '@modules/catalog/testing/open-catalog';
import { definitionRoutes } from '@shared';
import arRoot from '../../public/i18n/ar.json';
import arCatalog from '../../public/i18n/catalog/ar.json';
import enCatalog from '../../public/i18n/catalog/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, catalog: arCatalog } };
const english = { language: 'en' as const, translations: { ...enRoot, catalog: enCatalog } };
const API = '/api/v1/catalog';

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('what uses an entry, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it.each([
    {
      ...arabic,
      segment: 'assistive-tools',
      config: ASSISTIVE_TOOLS,
      kind: 'catalog.plan_type.assistiveTools',
      label: 'أنواع الخطط · الأدوات المساعدة · 2',
    },
    {
      ...english,
      segment: 'assistive-tools',
      config: ASSISTIVE_TOOLS,
      kind: 'catalog.plan_type.assistiveTools',
      label: 'Plan types · Assistive tools · 2',
    },
    {
      ...arabic,
      segment: 'measurement-methods',
      config: MEASUREMENT_METHODS,
      kind: 'catalog.skill.mastery',
      label: 'المهارات · معيار الإتقان · 2',
    },
    {
      ...english,
      segment: 'measurement-methods',
      config: MEASUREMENT_METHODS,
      kind: 'catalog.skill.mastery',
      label: 'Skills · Mastery criterion · 2',
    },
    {
      ...arabic,
      segment: 'medical-diagnoses',
      config: MEDICAL_DIAGNOSES,
      kind: 'diagnosis.medical_diagnoses',
      label: 'التشخيصات الطبية للطلاب · 2',
    },
    {
      ...english,
      segment: 'medical-diagnoses',
      config: MEDICAL_DIAGNOSES,
      kind: 'diagnosis.medical_diagnoses',
      label: "Students' medical diagnoses · 2",
    },
    {
      ...arabic,
      segment: 'medical-categories',
      config: MEDICAL_CATEGORIES,
      kind: 'diagnosis.medical_diagnoses',
      label: 'التشخيصات الطبية للطلاب · 2',
    },
    {
      ...english,
      segment: 'medical-categories',
      config: MEDICAL_CATEGORIES,
      kind: 'diagnosis.medical_diagnoses',
      label: "Students' medical diagnoses · 2",
    },
    ...[
      { segment: 'disciplines', config: DISCIPLINES },
      { segment: 'tools', config: TOOLS },
      { segment: 'skill-areas', config: SKILL_AREAS },
      { segment: 'skill-items', config: SKILL_ITEMS },
    ].flatMap((used) => [
      { ...arabic, ...used, kind: 'diagnosis.sections', label: 'أقسام التشخيص · 2' },
      { ...english, ...used, kind: 'diagnosis.sections', label: 'Diagnosis sections · 2' },
    ]),
    {
      ...arabic,
      segment: 'skill-items',
      config: SKILL_ITEMS,
      kind: 'iep.ieps',
      label: 'الخطط التربوية الفردية · 2',
    },
    {
      ...english,
      segment: 'skill-items',
      config: SKILL_ITEMS,
      kind: 'iep.ieps',
      label: 'IEPs · 2',
    },
  ])('names $kind on the page of the entry, $segment ($language)', async (given) => {
    const { segment, config, kind, label, ...translated } = given;
    const page = await openCatalog(
      `/catalog/${segment}/e1`,
      [{ path: `catalog/${segment}`, children: definitionRoutes(config) }],
      MAINTAINER,
      translated,
    );
    page.http
      .expectOne(`${API}/${segment}/e1`)
      .flush(detailsOf('e1', config.type.replace('catalog.', '')));
    page.http.expectOne(`${API}/${segment}/e1/usage`).flush([{ kind, count: 2 }]);
    await page.tick();
    await page.tick();
    const tab = translated.translations.definitions.tabs.usage;
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes(tab))!
      .click();
    await page.tick();
    await page.tick();
    const [row] = page.el.querySelectorAll('.usage li');
    expect(row.textContent!.replace(/\s+/g, ' ').trim()).toBe(label);
  });

  it.each([
    { ...arabic, label: 'الفئات العمرية التي يكون هذا قالبها الافتراضي · 2' },
    { ...english, label: 'Age ranges with this default template · 2' },
  ])('names the default mark on the page of a template ($language)', async (given) => {
    const { label, ...translated } = given;
    const page = await openCatalog(
      '/catalog/iep-templates/t1',
      [{ path: 'catalog/iep-templates', children: definitionRoutes(IEP_TEMPLATES) }],
      MAINTAINER,
      translated,
    );
    page.http.expectOne(`${API}/iep-templates/offered`).flush([]);
    page.http.expectOne(`${API}/iep-templates/t1`).flush(detailsOf('t1', 'iep_template'));
    await page.tick();
    page.http
      .expectOne(`${API}/iep-templates/t1/usage`)
      .flush([{ kind: 'catalog.default_template', count: 2 }]);
    await page.tick();
    const [row] = page.el.querySelectorAll('.usage li');
    expect(row.textContent!.replace(/\s+/g, ' ').trim()).toBe(label);
    expect(page.el.textContent).toContain(translated.translations.definitions.usage.cannotDelete);
  });
});
