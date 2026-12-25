import { definitionRoutes } from '@shared';
import { CATALOG_DEFINITION_TYPES } from '../catalog.types';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import {
  ACCOMMODATIONS,
  CHECKLISTS,
  GOALS,
  IEP_TEMPLATES,
  OBJECTIVES,
  SERVICES,
  SESSION_FORMS,
  SKILL_ITEMS,
} from './catalog-configs';

const early = summary('r1', 'age_range');
const old = { ...summary('r2', 'age_range'), isActive: false, isEffectivelyActive: false };
const NAMES = 'r1 en and r2 en (status.inactive)';

const LINKABLE = [GOALS, OBJECTIVES, SERVICES, ACCOMMODATIONS, SESSION_FORMS, CHECKLISTS].map(
  (config) => ({
    config,
    key: config.type.replace('catalog.', ''),
    route: CATALOG_DEFINITION_TYPES.find((t) => t.type === config.type)!.route,
  }),
);
/** Only a checklist has them. Its page and form read them with it. */
const ITEMS = { sections: [] };

describe.each(LINKABLE)('the Age ranges of an entry: $key', ({ config, key, route }) => {
  const api = `/api/v1${route}`;
  const open = (url: string, permissions: string[]) =>
    openCatalog(url, [{ path: route.slice(1), children: definitionRoutes(config) }], permissions);

  it('are named in the list, or it says all ages', async () => {
    const page = await open(route, READER);
    await page.settle();
    page.http
      .expectOne((r) => r.url === api)
      .flush({
        items: [
          listItem('e1', key, { links: { ageRanges: [early, old] } }),
          listItem('e2', key, { links: { ageRanges: [] } }),
        ],
        page: 1,
        pageSize: 20,
        totalCount: 2,
      });
    page.harness.detectChanges();
    const rows = [...page.el.querySelectorAll('tbody tr')].map((r) => r.textContent!);
    expect(rows[0]).toContain(NAMES);
    expect(rows[1]).toContain('catalog.ageRanges.allAges');
  });

  it.each([
    [
      [early, old],
      ['r1 ar', 'r2 ar', 'status.inactive'],
    ],
    [[], ['catalog.ageRanges.allAges']],
  ])('are on its page', async (ageRanges, shown) => {
    const page = await open(`${route}/e1`, READER);
    page.http
      .expectOne(`${api}/e1`)
      .flush({ ...detailsOf('e1', key, { links: { ageRanges } }), ...ITEMS });
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    const label = [...page.el.querySelectorAll('dl.fields dt')].find((dt) =>
      dt.textContent!.includes('catalog.fields.ageRanges'),
    )!;
    for (const text of shown) expect(label.nextElementSibling!.textContent).toContain(text);
  });

  it('are changed in its form', async () => {
    const page = await open(`${route}/e1/edit`, MAINTAINER);
    page.http.expectOne(`${api}/e1`).flush({
      ...detailsOf('e1', key, {
        // Without one, a session form is the shared default form, which is for everyone.
        attributes: key === 'session_form' ? { discipline: 'd1' } : {},
        links: { ageRanges: [early, old] },
      }),
      ...ITEMS,
    });
    page.harness.detectChanges();
    const lookup = page.http.expectOne(
      (r) => r.url === '/api/v1/catalog/age-ranges/lookup' && !!r.params.get('ids'),
    );
    expect(lookup.request.params.get('ids')).toBe('r1,r2');
    lookup.flush([early, old]);
    page.harness.detectChanges();
    expect(page.el.querySelector('label[for="link-ageRanges"]')).not.toBeNull();
    expect(page.el.querySelectorAll('mat-chip-row')).toHaveLength(2);
  });
});

describe('Age ranges', () => {
  it('are no link of a skill item, whose months are its own', () => {
    const withRanges = [...LINKABLE.map((k) => k.config), IEP_TEMPLATES];
    for (const config of withRanges) {
      expect(config.fields.some((f) => f.targetType === 'catalog.age_range')).toBe(true);
    }
    expect(SKILL_ITEMS.fields.some((f) => f.targetType === 'catalog.age_range')).toBe(false);
  });

  it('are shown with every objective listed on the page of a goal', async () => {
    const page = await openCatalog(
      '/catalog/goals/g1',
      [{ path: 'catalog/goals', children: definitionRoutes(GOALS) }],
      READER,
    );
    page.http.expectOne('/api/v1/catalog/goals/g1').flush(detailsOf('g1', 'goal'));
    const children = page.http.expectOne((r) => r.url === '/api/v1/catalog/objectives');
    expect(children.request.params.get('parentId')).toBe('g1');
    children.flush({
      items: [
        listItem('o1', 'objective', { links: { ageRanges: [early, old] } }),
        listItem('o2', 'objective', { links: { ageRanges: [] } }),
      ],
      page: 1,
      pageSize: 100,
      totalCount: 2,
    });
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes('catalog.objectives.title'))!
      .click();
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    const rows = [...page.el.querySelectorAll('.children li')].map((li) => li.textContent!);
    expect(rows[0]).toContain(NAMES);
    expect(rows[1]).toContain('catalog.ageRanges.allAges');
    expect(page.el.querySelector('a[href="/catalog/objectives/o1"]')).not.toBeNull();
  });
});
