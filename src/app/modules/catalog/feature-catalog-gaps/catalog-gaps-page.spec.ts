import { By } from '@angular/platform-browser';
import { catalogRoutes } from '../catalog.routes';
import { READER, openCatalog } from '../testing/open-catalog';

const URL = '/api/v1/catalog/gaps';
const gap = (kind: string, type: string, segment: string, id: string) => ({
  gap: kind,
  type: `catalog.${type}`,
  segment,
  entry: { id, code: id.toUpperCase(), nameAr: `${id} ar`, nameEn: `${id} en` },
});
const GAPS = [
  gap('NoRequiredSpecialization', 'medical_category', 'medical-categories', 'asd'),
  gap('NoDiscipline', 'medical_diagnosis', 'medical-diagnoses', 'rett'),
  gap('NoSkillItem', 'medical_diagnosis', 'medical-diagnoses', 'rett'),
  gap('NoObjective', 'skill_item', 'skill-items', 'i1'),
  gap('NoSessionForm', 'discipline', 'disciplines', 'slt'),
];

describe('CatalogGapsPage', () => {
  async function open(url = '/catalog/gaps') {
    const page = await openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], READER);
    const rows = () =>
      [...page.el.querySelectorAll('tbody tr')].map((r) => ({
        href: r.querySelector('a')?.getAttribute('href'),
        text: r.textContent!,
      }));
    return { ...page, rows };
  }

  it('lists what is missing, and each row opens the entry to fix', async () => {
    const { http, harness, rows } = await open();
    http.expectOne(URL).flush(GAPS);
    harness.detectChanges();
    expect(rows().map((r) => r.href)).toEqual([
      '/catalog/medical-categories/asd',
      '/catalog/medical-diagnoses/rett',
      '/catalog/medical-diagnoses/rett',
      '/catalog/skill-items/i1',
      '/catalog/disciplines/slt',
    ]);
    GAPS.forEach((g, i) => {
      expect(rows()[i].text).toContain(`catalog.gaps.missing.${g.gap}`);
      expect(rows()[i].text).toContain(g.entry.nameAr);
    });
  });

  it('is narrowed to one kind of gap, which stays in the address', async () => {
    const { http, harness, rows } = await open();
    http.expectOne(URL).flush(GAPS);
    harness.detectChanges();
    harness.fixture.debugElement
      .query(By.css('mat-select'))
      .triggerEventHandler('ngModelChange', 'NoObjective');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(rows().map((r) => r.href)).toEqual(['/catalog/skill-items/i1']);
  });

  it('names its filter when its texts are there before the page', async () => {
    const { el } = await open();
    expect(el.querySelector('mat-select')?.getAttribute('aria-label')).toBe(
      'catalog.gaps.missingLabel',
    );
  });

  it('opens on the kind of gap in the address', async () => {
    const { http, harness, rows } = await open('/catalog/gaps?gap=NoSkillItem');
    http.expectOne(URL).flush(GAPS);
    harness.detectChanges();
    expect(rows().map((r) => r.href)).toEqual(['/catalog/medical-diagnoses/rett']);
  });

  it('says that nothing is missing only once it has been read', async () => {
    const { http, harness, el } = await open();
    expect(el.textContent).not.toContain('catalog.gaps.empty');
    http.expectOne(URL).flush([]);
    harness.detectChanges();
    expect(el.textContent).toContain('catalog.gaps.empty');
  });

  it('says that the list could not be loaded, and tries again', async () => {
    const { http, harness, el, rows } = await open();
    http.expectOne(URL).flush(null, { status: 503, statusText: 'Service Unavailable' });
    harness.detectChanges();
    expect(el.textContent).not.toContain('catalog.gaps.empty');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    harness.detectChanges();
    http.expectOne(URL).flush(GAPS);
    harness.detectChanges();
    expect(rows()).toHaveLength(5);
  });

  it('is in the menu and on the overview', () => {
    const nav = JSON.stringify(catalogRoutes[0].data);
    expect(nav).toContain('/catalog/gaps');
    const overview = catalogRoutes[0].children!.find((r) => r.path === '')!;
    expect(JSON.stringify(overview.data!['extraLinks'])).toContain('/catalog/gaps');
  });
});
