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

  const failure = { status: 503, statusText: 'Unavailable' };
  const RUH = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', canManage: true };

  async function open() {
    const opened = await openCatalog(
      '/catalog/branch-services',
      [{ path: 'catalog/branch-services', component: BranchServicesPage }],
      [...READER, 'catalog.branch_services.view', 'catalog.branch_services.manage'],
    );
    const { harness, http, el } = opened;
    const settle = async () => {
      harness.detectChanges();
      await harness.fixture.whenStable();
    };
    await settle();
    const matrix = () => http.expectOne((r) => r.url.endsWith('/branch-services/matrix'));
    return {
      ...{ http, el, settle },
      /** The next reading of a kind, with one service offered nowhere; or its failure. */
      answer: async (code: string | null) => {
        const asked = matrix();
        const rows = http.expectOne((r) => r.url.endsWith('/lookup'));
        if (code) {
          rows.flush([summary(code, 'assessment-type')]);
          asked.flush({ kind: asked.request.params.get('kind'), branches: [RUH], cells: [] });
        } else asked.flush(null, failure);
        await settle();
      },
      press: async (selector: string, text = '') => {
        [...el.querySelectorAll<HTMLElement>(selector)]
          .find((e) => e.textContent.includes(text))!
          .click();
        await settle();
      },
      shows: () => ({
        loading: !!el.querySelector('app-skeleton'),
        failed: !!el.querySelector('app-load-failed'),
        matrix: el.querySelector('app-selection-matrix')?.textContent ?? '',
      }),
    };
  }

  it('says that it loads, that it could not be loaded, and loads it again', async () => {
    const { answer, press, shows } = await open();
    expect(shows()).toEqual({ loading: true, failed: false, matrix: '' });
    await answer(null);
    expect(shows()).toEqual({ loading: false, failed: true, matrix: '' });
    await press('app-load-failed button');
    expect(shows()).toEqual({ loading: true, failed: false, matrix: '' });
    await answer('hearing');
    expect(shows().matrix).toContain('hearing');
  });

  it('never shows the entries of one kind under the name of another', async () => {
    const { answer, press, shows } = await open();
    await answer('hearing');
    await press('[role="tab"]', 'catalog.branchServices.kinds.Service');
    expect(shows()).toEqual({ loading: true, failed: false, matrix: '' });
  });

  it('keeps the matrix while it is read again after a save, but not what may have changed when that fails', async () => {
    const { http, answer, press, shows, settle } = await open();
    await answer('hearing');
    await press('button[data-row]');
    await press('.bar button', 'common.save');
    document.querySelector<HTMLElement>('mat-dialog-actions button[matButton="filled"]')!.click();
    await vi.waitFor(() => http.expectOne((r) => r.method === 'PUT').flush(null));
    await settle();
    expect(shows().matrix).toContain('hearing');
    await answer(null);
    expect(shows()).toEqual({ loading: false, failed: true, matrix: '' });
  });
});
