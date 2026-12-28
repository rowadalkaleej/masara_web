import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { DefinitionListItem, definitionRoutes } from '@shared';
import { AGE_RANGES } from '../configs/catalog-configs';
import { MAINTAINER, READER, listItem, openCatalog } from '../testing/open-catalog';

const API = '/api/v1/catalog/age-ranges';
const ROUTES = [{ path: 'catalog/age-ranges', children: definitionRoutes(AGE_RANGES) }];

const range = (id: string, start: number, end: number, extra: Partial<DefinitionListItem> = {}) =>
  listItem(id, 'age_range', {
    attributes: { startMonths: start, endMonths: end },
    isReviewed: true,
    ...extra,
  });
const infants = range('r1', 0, 36);
const children = range('r2', 36, 72, { isReviewed: false });
const teens = range('r3', 144, 216);
const old = range('r4', 0, 12, { isActive: false, isEffectivelyActive: false });

const entry = (id: string) => ({ id, nameAr: `${id} ar`, nameEn: `${id} en` });
const links = (defaultTemplateId: string | null, templates: string[], goals: string[]) => ({
  defaultTemplateId,
  kinds: [
    { type: 'catalog.goal', segment: 'goals', entries: goals.map(entry) },
    { type: 'catalog.iep_template', segment: 'iep-templates', entries: templates.map(entry) },
  ],
});

async function open(permissions: string[], items = [teens, infants, old, children]) {
  const page = await openCatalog('/catalog/age-ranges', ROUTES, permissions);
  const flush = async (rows = items) => {
    await page.tick();
    page.http
      .expectOne((r) => r.url === API)
      .flush({ items: rows, page: 1, pageSize: 100, totalCount: rows.length });
    for (const { id } of rows) {
      page.http
        .expectOne(`${API}/${id}/links`)
        .flush(id === 'r1' ? links('t2', ['t1', 't2'], ['g1']) : links(null, [], []));
    }
    await page.tick();
  };
  await flush();
  const rows = () =>
    [...page.el.querySelectorAll('.cards > li')].map(
      (li) => li.querySelector('.name')?.textContent.trim() ?? `gap: ${li.textContent}`,
    );
  const card = (name: string) =>
    [...page.el.querySelectorAll('.cards > li')].find((li) => li.textContent!.includes(name))!;
  return { ...page, flush, rows, card };
}

describe('the list of Age ranges', () => {
  it('has a card for each range from the youngest, and a line for a gap', async () => {
    const page = await open(READER);
    expect(page.rows()).toEqual(['r4 ar', 'r1 ar', 'r2 ar', 'gap: catalog.ageRanges.gap', 'r3 ar']);
  });

  it('says on a card the state, the ages, the default template, and how much is linked', async () => {
    const page = await open(READER);
    const facts = (name: string) =>
      [...page.card(name).querySelectorAll('dd')].map((dd) => dd.textContent);
    expect(facts('r1 ar')).toEqual(['t2 ar', '2', '1']);
    expect(facts('r2 ar')).toEqual(['catalog.iepTemplates.standard', '0', '0']);
    expect(page.card('r1 ar').textContent).toContain('catalog.ageRanges.span');
    expect(page.card('r1 ar').textContent).toContain('status.active');
    expect(page.card('r1 ar').textContent).not.toContain('definitions.review.notReviewed');
    expect(page.card('r2 ar').textContent).toContain('definitions.review.notReviewed');
    expect(page.card('r4 ar').textContent).toContain('status.inactive');
  });

  it('opens the page of a range from its card', async () => {
    const page = await open(READER);
    page.card('r3 ar').querySelector('a')!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges/r3'));
  });

  it('leads from the old address of a chosen range to its page', async () => {
    await openCatalog('/catalog/age-ranges?range=r2', ROUTES, READER);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges/r2'));
  });

  it('reads every page of the list', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    const answer = (n: number, items: object[]) =>
      page.http
        .expectOne((r) => r.url === API && r.params.get('page') === `${n}`)
        .flush({ items, page: n, pageSize: 100, totalCount: 2 });
    answer(1, [infants]);
    answer(2, [children]);
    for (const id of ['r1', 'r2']) {
      page.http.expectOne(`${API}/${id}/links`).flush(links(null, [], []));
    }
    await page.tick();
    expect(page.el.querySelectorAll('app-entry-card')).toHaveLength(2);
  });

  it('offers a new range only to who may add one', async () => {
    const add = (el: HTMLElement) => el.querySelector('a[href="/catalog/age-ranges/new"]');
    const reader = await open(READER);
    expect(add(reader.el)).toBeNull();
    expect(reader.el.textContent).toContain('definitions.readOnly');
    TestBed.resetTestingModule();
    const maintainer = await open(MAINTAINER);
    expect(add(maintainer.el)).not.toBeNull();
    expect(maintainer.el.textContent).not.toContain('definitions.readOnly');
  });

  it('says that without ranges every entry fits every age', async () => {
    const page = await open(READER, []);
    expect(page.el.textContent).toContain('catalog.ageRanges.emptyMessage');
    expect(page.el.querySelector('.cards')).toBeNull();
  });

  it('says that it loads, and what could not be loaded, and tries again', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    expect(page.el.querySelector('mat-progress-bar')).not.toBeNull();
    const down = { status: 503, statusText: 'Unavailable' };
    page.http.expectOne((r) => r.url === API).flush(null, down);
    await page.tick();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http
      .expectOne((r) => r.url === API)
      .flush({ items: [infants], page: 1, pageSize: 100, totalCount: 1 });
    page.http.expectOne(`${API}/r1/links`).flush(links(null, [], []));
    await page.tick();
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    expect(page.el.querySelectorAll('app-entry-card')).toHaveLength(1);
  });

  it('shows the ranges when the links of one cannot be read, and tries again', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    const list = { items: [infants, children], page: 1, pageSize: 100, totalCount: 2 };
    page.http.expectOne((r) => r.url === API).flush(list);
    page.http.expectOne(`${API}/r1/links`).flush(links(null, ['t1'], []));
    page.http.expectOne(`${API}/r2/links`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    const facts = () =>
      [...page.el.querySelectorAll('app-entry-card')].map((c) => c.querySelectorAll('dd').length);
    // Without its numbers a card says nothing, and never that nothing is linked.
    expect(facts()).toEqual([3, 0]);
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http.expectOne((r) => r.url === API).flush(list);
    for (const id of ['r1', 'r2']) {
      page.http.expectOne(`${API}/${id}/links`).flush(links(null, [], []));
    }
    await page.tick();
    expect(facts()).toEqual([3, 3]);
    expect(page.el.querySelector('app-load-failed')).toBeNull();
  });
});
