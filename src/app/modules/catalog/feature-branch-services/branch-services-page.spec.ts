import { READER, openCatalog, summary } from '../testing/open-catalog';
import { BranchServicesPage } from './branch-services-page';

describe('BranchServicesPage', () => {
  it('shows which services of the catalog each branch offers', async () => {
    const { harness, http, el } = await openCatalog(
      '/catalog/branch-services',
      [{ path: 'catalog/branch-services', component: BranchServicesPage }],
      [...READER, 'catalog.branch_services.view'],
    );
    [...el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes('catalog.branchServices.kinds.Service'))!
      .click();
    harness.detectChanges();
    await harness.fixture.whenStable();

    http
      .expectOne(
        (r) =>
          r.url === '/api/v1/catalog/branch-services/matrix' && r.params.get('kind') === 'Service',
      )
      .flush({ kind: 'Service', branches: [], cells: [] });
    http
      .expectOne((r) => r.url === '/api/v1/catalog/services/lookup')
      .flush([summary('speech', 'service')]);
    harness.detectChanges();
    expect(el.querySelector('app-selection-matrix')!.textContent).toContain('speech');
  });
});
