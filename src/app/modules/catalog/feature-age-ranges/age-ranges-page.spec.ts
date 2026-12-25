import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NotificationService } from '@core';
import { DefinitionListItem, definitionRoutes } from '@shared';
import { AGE_RANGES } from '../configs/catalog-configs';
import { MAINTAINER, READER, detailsOf, listItem, openCatalog } from '../testing/open-catalog';

const API = '/api/v1/catalog/age-ranges';
const ROUTES = [{ path: 'catalog/age-ranges', children: definitionRoutes(AGE_RANGES) }];

const range = (id: string, start: number, end: number, extra: Partial<DefinitionListItem> = {}) =>
  listItem(id, 'age_range', {
    attributes: { startMonths: start, endMonths: end },
    isReviewed: true,
    ...extra,
  });
const infants = range('r1', 0, 36);
const children = range('r2', 36, 72);
const teens = range('r3', 144, 216);
const old = range('r4', 0, 12, { isActive: false, isEffectivelyActive: false });
const ALL = [teens, infants, old, children];

const entry = (id: string, extra = {}) => ({
  id,
  code: id.toUpperCase(),
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
  parentId: null,
  isActive: true,
  isEffectivelyActive: true,
  isReviewed: true,
  attributes: {},
  ...extra,
});
const NO_LINKS = {
  defaultTemplateId: null,
  kinds: [{ type: 'catalog.goal', segment: 'goals', entries: [] }],
};
const LINKS = {
  defaultTemplateId: 't1',
  kinds: [
    { type: 'catalog.goal', segment: 'goals', entries: [] },
    { type: 'catalog.objective', segment: 'objectives', entries: [entry('o1')] },
    {
      type: 'catalog.iep_template',
      segment: 'iep-templates',
      entries: [
        entry('t1'),
        entry('t2'),
        entry('t3', { isActive: false, isEffectivelyActive: false }),
      ],
    },
  ],
};

async function open(
  url: string,
  permissions: string[],
  items = ALL,
  links: object = NO_LINKS,
  routes = ROUTES,
) {
  const page = await openCatalog(url, routes, permissions);
  const flush = async (rows = items) => {
    await page.tick();
    page.http
      .expectOne((r) => r.method === 'GET' && r.url === API)
      .flush({ items: rows, page: 1, pageSize: 100, totalCount: rows.length });
    await page.tick();
  };
  const flushPanel = async (id: string, body: object | null = links, used = 0) => {
    await page.tick();
    page.http
      .match(`${API}/${id}/links`)
      .filter((r) => !r.cancelled)
      .forEach((r) =>
        body ? r.flush(body) : r.flush(null, { status: 503, statusText: 'Unavailable' }),
      );
    page.http
      .match(`${API}/${id}/usage`)
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush([{ kind: 'catalog.goal.ageRanges', count: used }]));
    await page.tick();
  };
  await flush();
  const segments = () =>
    [...page.el.querySelectorAll<HTMLElement>('.ruler li')].map((li) => {
      const [name] = [...li.querySelectorAll('strong')].map((s) => s.textContent);
      return `${name} ${li.style.flexGrow}`;
    });
  const pressed = () =>
    [...page.el.querySelectorAll('[aria-pressed="true"] strong')].map((s) => s.textContent);
  const button = (text: string) =>
    [...page.el.querySelectorAll<HTMLElement>('button, a')].find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent!).includes(text),
    );
  const click = async (text: string) => {
    button(text)!.click();
    await page.tick();
  };
  return { ...page, flush, flushPanel, segments, pressed, button, click };
}

describe('the Age ranges page', () => {
  it('draws the ranges from the youngest, with the gap between them', async () => {
    const page = await open('/catalog/age-ranges', READER);
    expect(page.segments()).toEqual([
      'r1 ar 36',
      'r2 ar 36',
      'catalog.ageRanges.gap 72',
      'r3 ar 72',
    ]);
    expect(page.el.querySelector('.inactive')!.textContent).toContain('r4 ar');
    expect(page.pressed()).toEqual(['r1 ar']);
  });

  it('reads every page of the list', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    const answer = (n: number, items: object[]) =>
      page.http
        .expectOne((r) => r.url === API && r.params.get('page') === `${n}`)
        .flush({ items, page: n, pageSize: 100, totalCount: 2 });
    answer(1, [infants]);
    answer(2, [children]);
    await page.tick();
    expect(page.el.querySelectorAll('.ruler button')).toHaveLength(2);
  });

  it('shows the chosen range, and keeps it in the address', async () => {
    const page = await open('/catalog/age-ranges', READER, ALL, LINKS);
    await page.flushPanel('r1');
    page.el.querySelector<HTMLElement>('#range-r3')!.click();
    await page.tick();
    await page.flushPanel('r3');
    expect(page.pressed()).toEqual(['r3 ar']);
    expect(page.el.querySelector('#selected-range')!.textContent).toBe('r3 ar');
    expect([...page.el.querySelectorAll('dd')].map((d) => d.textContent)).toEqual([
      '12 سنة',
      '18 سنة',
    ]);

    expect(page.el.querySelector('a[href="/catalog/objectives/o1"]')).not.toBeNull();
    expect(page.el.textContent).not.toContain('definitions.types.catalog_goal');
  });

  it('opens on the range of a link to it', async () => {
    const page = await open('/catalog/age-ranges/r2', READER);
    expect(page.pressed()).toEqual(['r2 ar']);
  });

  it('goes along the ruler with the arrow keys, in the direction of the language', async () => {
    const page = await open('/catalog/age-ranges', READER);
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await page.tick();
      return page.pressed()[0];
    };

    page.el.querySelector<HTMLElement>('#range-r1')!.focus();
    // Arabic: the ruler starts at the right.
    expect(await press('ArrowLeft')).toBe('r2 ar');
    expect(await press('ArrowLeft')).toBe('r3 ar');
    expect(await press('ArrowRight')).toBe('r2 ar');
    expect(await press('End')).toBe('r3 ar');
    expect(await press('Home')).toBe('r1 ar');
    expect(document.activeElement!.id).toBe('range-r1');
  });

  it('gives a reader no action', async () => {
    const page = await open('/catalog/age-ranges', READER, ALL, LINKS);
    await page.flushPanel('r1');
    expect(page.el.querySelector('#end')).toBeNull();
    expect(page.el.querySelector('a[href="/catalog/age-ranges/new"]')).toBeNull();
    expect(page.el.querySelector('.actions')).toBeNull();
    expect(page.button('makeDefault')).toBeUndefined();
    expect(page.el.textContent).toContain('catalog.ageRanges.defaultTemplate');
    expect(page.el.textContent).toContain('definitions.readOnly');
  });

  it('shows the next range moving with an end, and saves the end', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1');
    await page.click('catalog.ageRanges.yearMore');
    expect(page.segments().slice(0, 2)).toEqual(['r1 ar 48', 'r2 ar 24']);
    expect(page.el.querySelector('#end-effect')!.textContent).toContain('nextFollows');
    page.submit();
    page.http.expectOne(`${API}/r1`).flush(
      detailsOf('r1', 'age_range', {
        descriptionAr: 'وصف',
        attributes: { startMonths: 0, endMonths: 36 },
      }),
    );
    await page.tick();
    const put = page.http.expectOne({ method: 'PUT', url: `${API}/r1` });
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({
      nameAr: 'r1 ar',
      nameEn: 'r1 en',
      descriptionAr: 'وصف',
      descriptionEn: null,
      attributes: { startMonths: 0, endMonths: 48 },
    });
    put.flush({});
    await page.flush([range('r1', 0, 48), range('r2', 48, 72)]);
    expect(page.segments()).toEqual(['r1 ar 48', 'r2 ar 24']);
    expect(page.button('common.save')).toBeUndefined();
  });

  it('refuses an end that reaches into another range before it is sent', async () => {
    const page = await open('/catalog/age-ranges?range=r2', MAINTAINER);
    await page.flushPanel('r2');
    page.type('end', '150');
    await page.tick();
    expect(page.el.querySelector('.error')!.textContent).toBe('catalog.errors.age_ranges.overlap');
    expect(page.segments()).toContain('r2 ar 36');
    expect((page.button('common.save') as HTMLButtonElement).disabled).toBe(true);
    page.submit();
    page.http.expectNone(`${API}/r2`);
  });

  it('tells why the API refused an end', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1');
    page.type('end', '40');
    page.submit();
    page.http
      .expectOne(`${API}/r1`)
      .flush(detailsOf('r1', 'age_range', { attributes: { startMonths: 0, endMonths: 36 } }));
    await page.tick();
    page.http
      .expectOne({ method: 'PUT', url: `${API}/r1` })
      .flush(
        { code: 'catalog.age_ranges.overlap', overlaps: { nameAr: 'فئة' } },
        { status: 409, statusText: 'Conflict' },
      );
    await page.tick();
    expect(page.el.querySelector('.error')!.textContent).toBe('catalog.errors.age_ranges.overlap');
  });

  it('does not save over an end someone else moved meanwhile', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1');
    page.type('end', '40');
    page.submit();
    page.http
      .expectOne(`${API}/r1`)
      .flush(detailsOf('r1', 'age_range', { attributes: { startMonths: 0, endMonths: 30 } }));
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/r1` });
    await page.flush([range('r1', 0, 30), range('r2', 30, 72)]);
    expect(page.segments()).toEqual(['r1 ar 30', 'r2 ar 42']);
  });

  describe('while an end is being saved', () => {
    /** Sends the end of r1, then chooses r2 and tries an end there. */
    async function chooseAnother() {
      const page = await open('/catalog/age-ranges', MAINTAINER);
      await page.flushPanel('r1');
      page.type('end', '40');
      page.submit();
      page.http
        .expectOne(`${API}/r1`)
        .flush(detailsOf('r1', 'age_range', { attributes: { startMonths: 0, endMonths: 36 } }));
      await page.tick();
      page.el.querySelector<HTMLElement>('#range-r2')!.click();
      await page.tick();
      await page.flushPanel('r2');
      page.type('end', '100');
      return page;
    }
    const end = (el: HTMLElement) => el.querySelector<HTMLInputElement>('#end')!.value;

    it('leaves the range chosen since, and its end, alone', async () => {
      const page = await chooseAnother();
      page.http.expectOne({ method: 'PUT', url: `${API}/r1` }).flush({});
      await page.flush([range('r1', 0, 40), range('r2', 40, 72), teens]);
      expect(page.pressed()).toEqual(['r2 ar']);
      expect(end(page.el)).toBe('100');
    });

    it('tells a refusal without blaming the range chosen since', async () => {
      const page = await chooseAnother();
      const told = vi.spyOn(TestBed.inject(NotificationService), 'error');
      page.http
        .expectOne({ method: 'PUT', url: `${API}/r1` })
        .flush({ code: 'catalog.age_ranges.overlap' }, { status: 409, statusText: 'Conflict' });
      await page.tick();
      expect(told.mock.calls[0][0]).toBe('catalog.errors.age_ranges.overlap');
      expect(page.el.querySelector('.error')).toBeNull();
      expect(end(page.el)).toBe('100');
    });

    it('stays on the range chosen since when another one is deactivated', async () => {
      const page = await open('/catalog/age-ranges', MAINTAINER);
      await page.flushPanel('r1');
      await page.click('definitions.actions.deactivate');
      await page.accept();
      page.el.querySelector<HTMLElement>('#range-r2')!.click();
      await page.tick();
      page.http.expectOne({ method: 'POST', url: `${API}/r1/deactivate` }).flush({});
      await page.flush([{ ...infants, isActive: false, isEffectivelyActive: false }, children]);
      expect(page.pressed()).toEqual(['r2 ar']);
    });
  });

  it('asks before an end that was not saved is lost', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1');
    page.type('end', '40');
    void TestBed.inject(Router).navigateByUrl('/catalog/age-ranges/new');
    await page.tick();
    expect(document.querySelector('mat-dialog-container')!.textContent).toContain(
      'common.unsavedTitle',
    );
    expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges');
  });

  it('shows that it is loading', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    expect(page.el.querySelector('mat-progress-bar')).not.toBeNull();
  });

  it('marks the default template, and makes another active one the default', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER, ALL, LINKS);
    await page.flushPanel('r1');
    const rows = () =>
      [...page.el.querySelectorAll('.linked')].at(-1)!.querySelectorAll<HTMLElement>('li');
    expect(rows()[0].textContent).toContain('catalog.ageRanges.defaultTemplate');
    expect(rows()[1].querySelector('button')).not.toBeNull();
    expect(rows()[2].querySelector('button')).toBeNull();
    await page.click('catalog.ageRanges.makeDefault t2 ar');
    page.http.expectOne({ method: 'PUT', url: `${API}/r1/default-template/t2` }).flush(LINKS);
    await page.flush();
    await page.flushPanel('r1', { ...LINKS, defaultTemplateId: 't2' });
    expect(rows()[1].textContent).toContain('catalog.ageRanges.defaultTemplate');
  });

  it('deletes only a range nothing uses', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1', LINKS, 1);
    expect(page.button('definitions.actions.delete')).toBeUndefined();
    page.el.querySelector<HTMLElement>('#range-r2')!.click();
    await page.tick();
    await page.flushPanel('r2');
    await page.click('definitions.actions.delete');
    await page.accept();
    page.http.expectOne({ method: 'DELETE', url: `${API}/r2` }).flush(null);
    await page.flush([infants]);
    expect(page.segments()).toEqual(['r1 ar 36']);
  });

  it('offers delete by the permission to delete, not by the one to manage', async () => {
    const config = {
      ...AGE_RANGES,
      permissions: { ...AGE_RANGES.permissions, delete: 'catalog.delete' },
    };
    const routes = [{ path: 'catalog/age-ranges', children: definitionRoutes(config) }];
    const as = async (permissions: string[]) => {
      const page = await open('/catalog/age-ranges', permissions, ALL, NO_LINKS, routes);
      await page.flushPanel('r1');
      const shown = [
        page.button('definitions.actions.deactivate'),
        page.button('definitions.actions.delete'),
      ].map((b) => !!b);
      TestBed.resetTestingModule();
      return shown;
    };
    expect(await as(MAINTAINER)).toEqual([true, false]);
    expect(await as([...READER, 'catalog.delete'])).toEqual([false, true]);
  });

  it('keeps a range chosen when it is deactivated, without an end to move', async () => {
    const page = await open('/catalog/age-ranges', MAINTAINER);
    await page.flushPanel('r1');
    await page.click('definitions.actions.deactivate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${API}/r1/deactivate` }).flush({});
    await page.flush([{ ...infants, isActive: false, isEffectivelyActive: false }, children]);
    expect(page.pressed()).toEqual(['r1 ar']);
    expect(page.segments()).toEqual(['catalog.ageRanges.gap 36', 'r2 ar 36']);
    expect(page.el.querySelector('#end')).toBeNull();
    expect(page.button('definitions.actions.activate')).toBeDefined();
  });

  it('says that without ranges every entry fits every age', async () => {
    const page = await open('/catalog/age-ranges', READER, []);
    expect(page.el.textContent).toContain('catalog.ageRanges.emptyMessage');
    expect(page.el.querySelector('.ruler')).toBeNull();
  });

  it('says what could not be loaded, and tries again', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, READER);
    page.http
      .expectOne((r) => r.url === API)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http
      .expectOne((r) => r.url === API)
      .flush({ items: [infants], page: 1, pageSize: 100, totalCount: 1 });
    await page.tick();
    expect(page.el.querySelector('#range-r1')).not.toBeNull();
    page.http.expectOne(`${API}/r1/links`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    expect(page.el.querySelector('app-load-failed')).not.toBeNull();
    expect(page.el.textContent).not.toContain('catalog.ageRanges.noneLinked');
  });

  it('adds a range in months, and names the range it overlaps', async () => {
    const page = await openCatalog('/catalog/age-ranges/new', ROUTES, MAINTAINER);
    page.type('code', 'R9');
    page.type('nameAr', 'فئة');
    page.type('nameEn', 'Range');
    page.submit();
    expect(page.el.querySelectorAll('.error')).toHaveLength(2);
    page.type('attr-startMonths', '0');
    page.type('attr-endMonths', '36');
    page.submit();
    const post = page.http.expectOne({ method: 'POST', url: API });
    expect(post.request.body).toMatchObject({
      code: 'R9',
      attributes: { startMonths: 0, endMonths: 36 },
    });
    post.flush(
      { code: 'catalog.age_ranges.overlap', overlaps: { nameAr: 'فئة أخرى' } },
      { status: 409, statusText: 'Conflict' },
    );
    page.harness.detectChanges();
    expect(page.el.querySelector('[role="alert"]')!.textContent).toBe(
      'catalog.errors.age_ranges.overlap',
    );
  });

  it('shows the history, the default marks included, to who may read the audit', async () => {
    const page = await open('/catalog/age-ranges', [...READER, 'audit.view']);
    await page.flushPanel('r1');
    await page.click('audit.history');
    page.http
      .expectOne((r) => r.url === '/api/v1/audit' && r.params.get('entityId') === 'r1')
      .flush({
        items: [
          {
            id: 'a1',
            timestamp: '2026-12-25T10:00:00Z',
            action: 'Update',
            entityName: 'DefaultTemplate',
            entityId: 'r1',
            module: 'catalog',
            userId: 'u1',
            userEmail: 'layla@example.test',
            oldValues: { TemplateId: 't1', MarkedAt: '2026-01-01T00:00:00Z' },
            newValues: { TemplateId: 't2', MarkedAt: '2026-12-25T10:00:00Z' },
            changedColumns: ['TemplateId', 'MarkedAt'],
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
      });
    page.http
      .expectOne((r) => r.url === '/api/v1/catalog/iep-templates/lookup')
      .flush([entry('t1'), entry('t2')]);
    page.harness.detectChanges();
    const changes = [...page.el.querySelectorAll('app-audit-table .changes li')].map((c) =>
      [...c.querySelectorAll('strong, bdi')].map((part) => part.textContent),
    );
    expect(changes).toEqual([['audit.fields.TemplateId', 't1 ar', 't2 ar']]);
  });
});
