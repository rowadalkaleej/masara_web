import { loadModuleHistory } from '@shared';
import { catalogRoutes } from './catalog.routes';
import { DISCIPLINES, GOALS } from './configs/catalog-configs';
import { READER, openCatalog, summary } from './testing/open-catalog';

const change = (id: string, extra: object) => ({
  id,
  timestamp: '2026-12-25T10:00:00Z',
  action: 'Update',
  entityName: 'ReferenceDefinition',
  entityId: id,
  module: 'catalog',
  userId: 'u1',
  userEmail: 'omar@example.test',
  oldValues: { NameEn: 'Old' },
  newValues: { NameEn: 'New' },
  changedColumns: ['NameEn'],
  ...extra,
});

describe('the change history of the catalog', () => {
  it('names the entry of every change and links to it, so a maintainer can correct it', async () => {
    const { http, harness, el } = await openCatalog(
      '/catalog/history',
      [{ path: 'catalog', children: catalogRoutes }],
      [...READER, 'audit.view'],
    );
    harness.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/audit' && r.params.get('module') === 'catalog')
      .flush({
        items: [
          change('d1', {}),
          change('slt', {
            action: 'Create',
            entityName: 'StandardSetEntry',
            oldValues: null,
            newValues: { DefinitionId: 'slt', AddedAt: '2026-12-25T10:00:00Z', AddedBy: 'u1' },
            changedColumns: [],
          }),
          change('m1', {}),
          change('gone', {
            action: 'Delete',
            oldValues: { Type: 'catalog.skill', Code: 'GONE', NameAr: 'محذوف', NameEn: 'Gone' },
            newValues: null,
            changedColumns: [],
          }),
        ],
        page: 1,
        pageSize: 10,
        totalCount: 4,
      });
    // One request for all of them, whatever their types are.
    const lookup = http.expectOne((r) => r.url.endsWith('/lookup'));
    expect(lookup.request.url).toBe('/api/v1/catalog/definitions/lookup');
    expect(lookup.request.params.get('ids')!.split(',')).toEqual(['d1', 'slt', 'm1', 'gone']);
    lookup.flush([
      summary('d1', 'medical_diagnosis'),
      summary('slt', 'discipline'),
      summary('m1', 'rating_meaning'),
    ]);
    harness.detectChanges();

    const rows = [...el.querySelectorAll('app-audit-table tbody tr')];
    const links = rows.map((r) => r.querySelector('a')?.getAttribute('href') ?? null);
    expect(links).toEqual([
      '/catalog/medical-diagnoses/d1',
      '/catalog/disciplines/slt',
      '/catalog/rating-meanings/m1',
      null,
    ]);
    expect(rows[0].textContent).toContain('d1 ar');
    expect(rows[3].textContent).toContain('محذوف');
    // Adding to the standard set says so, without ids.
    expect(rows[1].querySelector('.changes')!.textContent!.trim()).toBe('');
  });

  /** A module's history over two configs, with this route data. */
  async function openHistory(data: object) {
    const page = await openCatalog(
      '/history',
      [
        {
          path: 'history',
          loadComponent: loadModuleHistory,
          data: { module: 'catalog', configs: [GOALS, DISCIPLINES], ...data },
        },
      ],
      [...READER, 'audit.view'],
    );
    const flush = (items: object[]) => {
      page.harness.detectChanges();
      page.http
        .expectOne((r) => r.url === '/api/v1/audit')
        .flush({ items, page: 1, pageSize: 10, totalCount: 30 });
      page.harness.detectChanges();
    };
    const lookups = () => page.http.match((r) => r.url.endsWith('/lookup'));
    return { ...page, flush, lookups };
  }

  it('asks type by type where the module has no lookup of all its types', async () => {
    const page = await openHistory({});
    page.flush([change('g1', {})]);
    const asked = page.lookups();
    expect(asked.map((r) => r.request.url)).toEqual([
      '/api/v1/catalog/goals/lookup',
      '/api/v1/catalog/disciplines/lookup',
    ]);
    asked[0].flush([summary('g1', 'goal')]);
    asked[1].flush([]);
    page.harness.detectChanges();
    expect(page.el.querySelector('tbody a')!.getAttribute('href')).toBe('/catalog/goals/g1');
  });

  it('asks for an entry once, on every page of the history', async () => {
    const page = await openHistory({ sharedLookup: true });
    page.flush([change('g1', {}), change('g1', { id: 'again' })]);
    const [first] = page.lookups();
    expect(first.request.params.get('ids')).toBe('g1');
    first.flush([summary('g1', 'goal')]);
    page.harness.detectChanges();
    page.el.querySelector<HTMLElement>('.mat-mdc-paginator-navigation-next')!.click();
    page.flush([change('g1', {}), change('slt', {})]);
    expect(page.lookups().map((r) => r.request.params.get('ids'))).toEqual(['slt']);
  });

  it('asks for a hundred entries at a time', async () => {
    const page = await openHistory({ sharedLookup: true });
    page.flush(Array.from({ length: 101 }, (_, i) => change(`g${i}`, {})));
    const sizes = page.lookups().map((r) => r.request.params.get('ids')!.split(',').length);
    expect(sizes).toEqual([100, 1]);
  });

  it('opens the rating meanings from the link of one meaning', async () => {
    const { http } = await openCatalog(
      '/catalog/rating-meanings/m1',
      [{ path: 'catalog', children: catalogRoutes }],
      READER,
    );
    http.expectOne('/api/v1/catalog/rating-scale');
  });
});
