import { catalogRoutes } from './catalog.routes';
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
    for (const request of http.match((r) => r.url.endsWith('/lookup'))) {
      const ids = request.request.params.get('ids')!.split(',');
      const found = { 'medical-diagnoses': 'd1', disciplines: 'slt', 'rating-meanings': 'm1' };
      const segment = request.request.url.split('/').at(-2)!;
      const id = found[segment as keyof typeof found];
      request.flush(
        ids.includes(id)
          ? [summary(id, { d1: 'medical_diagnosis', slt: 'discipline', m1: 'rating_meaning' }[id]!)]
          : [],
      );
    }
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

  it('opens the rating meanings from the link of one meaning', async () => {
    const { http } = await openCatalog(
      '/catalog/rating-meanings/m1',
      [{ path: 'catalog', children: catalogRoutes }],
      READER,
    );
    http.expectOne('/api/v1/catalog/rating-scale');
  });
});
