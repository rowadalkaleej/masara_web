import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { catalogRoutes } from '../catalog.routes';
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
      [{ path: 'catalog', children: catalogRoutes }],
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
      /** Answers the question that is open with the words of this button. */
      reply: async (button: string) => {
        const dialog = () => document.querySelector('mat-dialog-container');
        await vi.waitFor(() => expect(dialog()?.textContent).toContain('common.unsavedTitle'));
        [...dialog()!.querySelectorAll('button')]
          .find((b) => b.textContent.includes(button))!
          .click();
        await vi.waitFor(() => expect(dialog()).toBeNull());
        await settle();
      },
      openKind: () => el.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim(),
      hasMarks: () => !!el.querySelector('.bar'),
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

  it('asks before another kind takes the place of marks that are not saved', async () => {
    const { answer, press, shows, reply, openKind, hasMarks } = await open();
    await answer('hearing');
    await press('button[data-row]');

    await press('[role="tab"]', 'catalog.branchServices.kinds.Service');
    await reply('common.cancel');
    expect(shows().matrix).toContain('hearing');
    expect(hasMarks()).toBe(true);
    expect(openKind()).toBe('catalog.branchServices.kinds.AssessmentType');

    await press('[role="tab"]', 'catalog.branchServices.kinds.Service');
    await reply('common.leave');
    expect(openKind()).toBe('catalog.branchServices.kinds.Service');
    await answer('speech');
    expect(shows().matrix).toContain('speech');
    expect(hasMarks()).toBe(false);
  });

  it('asks before the page is left with marks that are not saved, and only then', async () => {
    const { answer, press, reply, hasMarks } = await open();
    await answer('hearing');
    const router = TestBed.inject(Router);
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    await press('button[data-row]');
    expect(closing()).toBe(true);

    const refused = router.navigateByUrl('/forbidden');
    await reply('common.cancel');
    expect(await refused).toBe(false);
    expect(router.url).toBe('/catalog/branch-services');
    expect(hasMarks()).toBe(true);

    await press('.bar button', 'definitions.matrix.discard');
    expect(await router.navigateByUrl('/forbidden')).toBe(true);
  });
});
