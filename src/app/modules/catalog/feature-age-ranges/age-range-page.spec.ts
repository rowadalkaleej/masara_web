import { AgeRangePage } from './age-range-page';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NotificationService } from '@core';
import { DefinitionDetails, definitionRoutes } from '@shared';
import { AGE_RANGES } from '../configs/catalog-configs';
import { BehaviorSubject } from 'rxjs';
import { MAINTAINER, READER, detailsOf, listItem, openCatalog } from '../testing/open-catalog';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';

const API = '/api/v1/catalog/age-ranges';
const ROUTES = [{ path: 'catalog/age-ranges', children: definitionRoutes(AGE_RANGES) }];
const PAGE = '/catalog/age-ranges/r1';

const range = (id: string, start: number, end: number) =>
  listItem(id, 'age_range', { attributes: { startMonths: start, endMonths: end } });
const ALL = [range('r3', 144, 216), range('r1', 0, 36), range('r2', 36, 72)];
/** The answer for the range r1. */
const saved = (start: number, end: number, extra: Partial<DefinitionDetails> = {}) =>
  detailsOf('r1', 'age_range', {
    descriptionAr: 'وصف',
    attributes: { startMonths: start, endMonths: end },
    ...extra,
  });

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
const OFF = { isActive: false, isEffectivelyActive: false };
const LINKS = {
  defaultTemplateId: 't2',
  kinds: [
    { type: 'catalog.goal', segment: 'goals', entries: [] },
    { type: 'catalog.objective', segment: 'objectives', entries: [entry('o1'), entry('o2', OFF)] },
    {
      type: 'catalog.iep_template',
      segment: 'iep-templates',
      entries: [entry('t1'), entry('t2'), entry('t3', OFF)],
    },
  ],
};
const DOWN = { status: 503, statusText: 'Unavailable' };

interface Answers {
  details?: DefinitionDetails;
  links?: object | null;
  used?: number;
  ranges?: object[];
}

async function open(
  permissions: string[],
  first: Answers = {},
  { url = PAGE, config = AGE_RANGES } = {},
) {
  const page = await openCatalog(
    url,
    [{ path: 'catalog/age-ranges', children: definitionRoutes(config) }],
    permissions,
  );
  /** Answers what the page asks now. */
  const flush = async ({ details, links = NO_LINKS, used = 0, ranges = ALL }: Answers = {}) => {
    await page.tick();
    const lists = page.http
      .match((r) => r.method === 'GET' && r.url === API)
      .filter((r) => !r.cancelled);
    expect(lists).toHaveLength(1);
    lists[0].flush({ items: ranges, page: 1, pageSize: 100, totalCount: ranges.length });
    for (const r of page.http.match(`${API}/r1/links`).filter((r) => !r.cancelled)) {
      if (links) r.flush(links);
      else r.flush(null, DOWN);
    }
    page.http
      .match({ method: 'GET', url: `${API}/r1` })
      .forEach((r) => r.flush(details ?? saved(0, 36)));
    await page.tick();
    page.http
      .match(`${API}/r1/usage`)
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush([{ kind: 'catalog.goal.ageRanges', count: used }]));
    await page.tick();
  };
  await flush(first);
  const button = (text: string) =>
    [...page.el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent!).includes(text),
    );
  const click = async (text: string) => {
    button(text)!.click();
    await page.tick();
  };
  const effect = () => page.el.querySelector('#ages-effect')!.textContent!.trim();
  const values = () => [...page.el.querySelectorAll('.fields dd')].map((d) => d.textContent.trim());
  const put = () => page.http.expectOne({ method: 'PUT', url: `${API}/r1` });
  return { ...page, flush, button, click, effect, values, put };
}
const edit = async (first: Answers = {}) => {
  const page = await open(MAINTAINER, first);
  await page.click('definitions.actions.edit');
  await page.flush(first);
  return page;
};
const CONFLICT = { status: 409, statusText: 'Conflict' };
const OVERLAP = { code: 'catalog.age_ranges.overlap', overlaps: { nameAr: 'فئة' } };
/** What the person was told in a notification. */
const told = () =>
  TestBed.inject(NotificationService)
    .notifications()
    .map((n) => [n.severity, n.messageKey, n.params?.['name'], n.params?.['reason']]);

describe('the page of an Age range', () => {
  it('opens for reading, without an action for a reader', async () => {
    const page = await open(READER, { links: LINKS });
    expect(page.values()).toEqual(['r1 ar', 'r1 en', 'catalog.ageRanges.birth', '3 سنوات']);
    expect(page.el.querySelector('.summary')!.textContent).toContain('status.active');
    expect(page.el.querySelector('input')).toBeNull();
    expect(page.el.querySelectorAll('button')).toHaveLength(0);
    expect(page.el.textContent).toContain('definitions.readOnly');
    page.http.expectNone(`${API}/r1/usage`);
  });

  it('lists what is linked by kind, and the templates as cards, the default one first', async () => {
    const page = await open(READER, { links: LINKS });
    expect(page.el.querySelector('a[href="/catalog/objectives/o1"]')).not.toBeNull();
    expect(page.el.querySelector('.linked')!.textContent).toContain('status.inactive');
    expect(page.el.textContent).not.toContain('definitions.types.catalog_goal');
    expect(page.el.textContent).not.toContain('definitions.types.catalog_iep_template');
    const cards = [...page.el.querySelectorAll('app-entry-card')];
    expect(cards.map((c) => c.querySelector('a')!.getAttribute('href'))).toEqual([
      '/catalog/iep-templates/t2',
      '/catalog/iep-templates/t1',
      '/catalog/iep-templates/t3',
    ]);
    expect(cards.map((c) => c.querySelector('.marks')!.textContent.trim())).toEqual([
      'catalog.ageRanges.defaultTemplate',
      'status.active',
      'status.inactive',
    ]);
  });

  it('says when nothing is linked, and offers to try again when that is not known', async () => {
    const page = await open(READER, { links: null });
    expect(page.el.textContent).not.toContain('catalog.ageRanges.noneLinked');
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.flush();
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    expect(page.el.textContent).toContain('catalog.ageRanges.noneLinked');
    expect(page.el.textContent).toContain('catalog.ageRanges.noTemplates');
  });

  it('says that it loads, and tries again when it could not', async () => {
    const page = await openCatalog(PAGE, ROUTES, READER);
    expect(page.el.querySelector('app-skeleton')).not.toBeNull();
    page.http.expectOne(`${API}/r1`).flush(null, DOWN);
    // The other reads were given up with it.
    expect(page.http.match(() => true).every((r) => r.cancelled)).toBe(true);
    await page.tick();
    const again = page.el.querySelector<HTMLElement>('app-load-failed button')!;
    again.focus();
    again.click();
    await page.tick();
    page.http
      .expectOne((r) => r.url === API)
      .flush({ items: ALL, page: 1, pageSize: 100, totalCount: 3 });
    page.http.expectOne(`${API}/r1/links`).flush(NO_LINKS);
    page.http.expectOne(`${API}/r1`).flush(saved(0, 36));
    await page.tick();
    expect(expectFocusOn('r1 ar').tagName).toBe('H1');
  });

  it('says that the next range moves with the end, and saves', async () => {
    const page = await edit();
    await page.click('catalog.ageRanges.end: catalog.ageRanges.yearMore');
    expect(page.effect()).toContain('catalog.ageRanges.nextFollows');
    page.type('nameEn', 'Early');
    page.submit();
    const put = page.put();
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({
      nameAr: 'r1 ar',
      nameEn: 'Early',
      descriptionAr: 'وصف',
      descriptionEn: null,
      attributes: { startMonths: 0, endMonths: 48 },
    });
    put.flush(saved(0, 48, { nameEn: 'Early', version: 8 }));
    await page.flush({ ranges: [range('r1', 0, 48), range('r2', 48, 72)] });
    expect(page.values().slice(1)).toEqual(['Early', 'catalog.ageRanges.birth', '4 سنوات']);
    expect(page.button('common.save')).toBeUndefined();

    // The neighbour that moved along is the one that the next change is checked against.
    await page.click('definitions.actions.edit');
    page.type('attr-endMonths', '71');
    expect(page.effect()).toContain('catalog.ageRanges.nextFollows');
    page.submit();
    expect(page.put().request.headers.get('If-Match')).toBe('"8"');
  });

  it('refuses an end before the start, and moves to the reason', async () => {
    const page = await edit();
    page.type('attr-startMonths', '40');
    expect(page.effect()).toBe('catalog.ageRanges.endBeforeStart');
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/r1` });
    expect(document.activeElement!.textContent!.trim()).toBe('catalog.ageRanges.endBeforeStart');
  });

  it('says that ages overlap another range, and moves there when the API refuses them', async () => {
    const page = await edit();
    page.type('attr-endMonths', '150');
    expect(page.effect()).toBe('catalog.errors.age_ranges.overlap');
    page.submit();
    page.put().flush(OVERLAP, CONFLICT);
    await page.tick();
    expect(document.activeElement!.closest('#ages-effect')).not.toBeNull();
    expect(document.activeElement!.textContent!.trim()).toBe('catalog.errors.age_ranges.overlap');
  });

  it('reads the neighbours again when an edit starts', async () => {
    const page = await open(MAINTAINER);
    await page.click('definitions.actions.edit');
    await page.flush({ ranges: [range('r1', 0, 36), range('r2', 60, 72)] });
    page.type('attr-endMonths', '50');
    expect(page.effect()).toBe('catalog.ageRanges.newAges');
  });

  it('saves over an overlap that was solved during the edit', async () => {
    const page = await edit();
    page.type('attr-endMonths', '150');
    page.submit();
    page.put().flush(saved(0, 150, { version: 8 }));
    await page.flush({ ranges: [range('r1', 0, 150)] });
    expect(page.button('common.save')).toBeUndefined();
    expect(page.values()[3]).toContain('12 سنة');
  });

  it('checks an inactive range against no other', async () => {
    const page = await edit({ details: saved(0, 36, { isActive: false }) });
    page.type('attr-endMonths', '150');
    expect(page.effect()).toBe('catalog.ageRanges.newAges');
  });

  it.each([
    ['1201', 'validation.out_of_range'],
    ['40.5', 'validation.integer'],
    ['', 'validation.required'],
  ])('refuses an end of "%s"', async (typed, error) => {
    const page = await edit();
    page.type('attr-endMonths', typed);
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/r1` });
    expect(page.el.querySelector('.field .error')!.textContent).toBe(error);
    expect(document.activeElement!.closest('.field')!.textContent).toContain(error);
  });

  it('tells why the API refused the ages, and keeps them', async () => {
    const page = await edit();
    page.type('attr-endMonths', '40');
    page.submit();
    page
      .put()
      .flush(
        { code: 'catalog.age_ranges.overlap', overlaps: { nameAr: 'فئة' } },
        { status: 409, statusText: 'Conflict' },
      );
    await page.tick();
    expect(page.el.querySelector('form [role="alert"]')!.textContent.trim()).toBe(
      'catalog.errors.age_ranges.overlap',
    );
    expect(page.el.querySelector<HTMLInputElement>('#attr-endMonths')!.value).toBe('40');
  });

  it('keeps what was typed when someone else saved first, and reads theirs on request', async () => {
    const page = await edit();
    page.type('attr-endMonths', '40');
    page.submit();
    page
      .put()
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await page.tick();
    const end = () => page.el.querySelector<HTMLInputElement>('#attr-endMonths')!.value;
    expect(end()).toBe('40');
    expect(page.el.textContent).toContain('definitions.form.conflict');
    const reload = page.el.querySelector<HTMLElement>('.reload')!;
    reload.focus();
    reload.click();
    await page.flush({ details: saved(0, 30, { version: 8 }) });
    expect(end()).toBe('30');
    expect(expectFocusOn('r1 ar').tagName).toBe('H1');
    expect(page.el.textContent).not.toContain('definitions.form.conflict');
  });

  it('opens "Page not found" when it was deleted meanwhile, without asking about what was typed', async () => {
    const page = await edit();
    page.type('attr-endMonths', '40');
    page.submit();
    page.put().flush({ code: 'common.concurrency_conflict' }, CONFLICT);
    await page.tick();
    const open = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    page.el.querySelector<HTMLElement>('.reload')!.click();
    await page.tick();
    page.http.expectOne(`${API}/r1`).flush(null, { status: 404, statusText: 'Not Found' });
    await page.tick();
    expect(open).toHaveBeenCalledExactlyOnceWith('/not-found', { skipLocationChange: true });
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    const shown = page.el.querySelector('app-age-range-page');
    expect(shown).not.toBeNull();
    const { componentInstance } = page.harness.routeDebugElement!;
    expect((componentInstance as AgeRangePage).hasUnsavedChanges()).toBe(false);
  });

  it('puts every value back on cancel, and then asks nothing on leaving', async () => {
    const page = await edit();
    page.type('nameAr', 'أخرى');
    page.type('attr-startMonths', '6');
    page.type('attr-endMonths', '40');
    await page.click('common.cancel');
    expect(page.values()).toEqual(['r1 ar', 'r1 en', 'catalog.ageRanges.birth', '3 سنوات']);
    await page.click('definitions.actions.edit');
    expect(page.el.querySelector<HTMLInputElement>('#attr-endMonths')!.value).toBe('36');
    void TestBed.inject(Router).navigateByUrl('/catalog/age-ranges');
    await page.tick();
    expect(document.querySelector('mat-dialog-container')).toBeNull();
  });

  it('asks before changes that were not saved are lost', async () => {
    const page = await edit();
    page.type('attr-endMonths', '40');
    void TestBed.inject(Router).navigateByUrl('/catalog/age-ranges');
    await page.tick();
    expect(document.querySelector('mat-dialog-container')!.textContent).toContain(
      'common.unsavedTitle',
    );
    expect(TestBed.inject(Router).url).toBe(PAGE);
  });

  it('asks on Back too, and keeps the changes of whoever stays', async () => {
    const page = await openCatalog('/catalog/age-ranges', ROUTES, MAINTAINER);
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    await router.navigateByUrl(`${PAGE}/edit`);
    await page.tick();
    const answer = (url: string, body: object) =>
      page.http
        .match((r) => r.url === url)
        .filter((r) => !r.cancelled)
        .forEach((r) => r.flush(body));
    answer(API, { items: ALL, page: 1, pageSize: 100, totalCount: 3 });
    answer(`${API}/r1/links`, NO_LINKS);
    answer(`${API}/r1`, saved(0, 36));
    await page.tick();
    page.type('attr-endMonths', '40');
    TestBed.inject(Location).back();
    await vi.waitFor(() =>
      expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
        'common.unsavedTitle',
      ),
    );
    document
      .querySelector<HTMLElement>('mat-dialog-actions button:not([matButton="filled"])')!
      .click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    await page.tick();
    expect(router.url).toBe(`${PAGE}/edit`);
    expect(page.el.querySelector<HTMLInputElement>('#attr-endMonths')!.value).toBe('40');
  });

  describe('when a save ends after the person has left', () => {
    /** Sends 40 as the end of r1, then goes to this address. */
    const leave = async (url: string) => {
      const page = await edit();
      page.type('attr-endMonths', '40');
      page.submit();
      const put = page.put();
      const left = TestBed.inject(Router).navigateByUrl(url);
      await page.tick();
      await page.accept();
      await left;
      await page.tick();
      return { ...page, put };
    };
    /** r2 is opened in the same page, and edited. */
    const editNext = async () => {
      const page = await leave('/catalog/age-ranges/r2');
      const answer = async () => {
        const list = page.http.match((r) => r.url === API).filter((r) => !r.cancelled);
        list.forEach((r) => r.flush({ items: ALL, page: 1, pageSize: 100, totalCount: 3 }));
        for (const r of page.http.match(`${API}/r2/links`)) if (!r.cancelled) r.flush(NO_LINKS);
        page.http
          .match(`${API}/r2`)
          .forEach((r) =>
            r.flush(
              detailsOf('r2', 'age_range', { attributes: { startMonths: 36, endMonths: 72 } }),
            ),
          );
        await page.tick();
      };
      await answer();
      await page.click('definitions.actions.edit');
      await answer();
      page.type('attr-endMonths', '80');
      return page;
    };
    const untouched = (page: Awaited<ReturnType<typeof editNext>>) => {
      expect(page.el.querySelector('h1')!.textContent).toContain('r2 ar');
      expect(page.el.querySelector<HTMLInputElement>('#nameAr')!.value).toBe('r2 ar');
      expect(page.el.querySelector<HTMLInputElement>('#attr-endMonths')!.value).toBe('80');
      expect(page.el.querySelector('form [role="alert"]')).toBeNull();
      expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges/r2');
    };

    it('tells a refusal in a notification that names the range', async () => {
      const page = await leave('/catalog/age-ranges');
      page.put.flush(OVERLAP, CONFLICT);
      await page.tick();
      expect(told()).toEqual([
        ['error', 'catalog.cards.notSaved', 'r1 ar', 'catalog.errors.age_ranges.overlap'],
      ]);
    });

    it('tells a refused field too', async () => {
      const page = await leave('/catalog/age-ranges');
      page.put.flush(
        {
          code: 'validation.failed',
          errors: [{ field: 'attributes.endMonths', code: 'validation.out_of_range' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await page.tick();
      expect(told()[0][3]).toBe('validation.out_of_range');
    });

    it('leaves the range opened since alone when it is refused', async () => {
      const page = await editNext();
      page.put.flush(OVERLAP, CONFLICT);
      await page.tick();
      untouched(page);
      expect(told()).toHaveLength(1);
      expect(canBePressed(page.button('common.save')!)).toBe(true);
    });

    it('leaves the range opened since alone when it succeeds', async () => {
      const page = await editNext();
      page.put.flush(saved(0, 40, { version: 8 }));
      await page.tick();
      untouched(page);
      expect(told()).toEqual([['success', 'definitions.form.saved', undefined, undefined]]);
    });
  });

  it('leads from an address of the ruler to the range that was chosen in it', async () => {
    await openCatalog(`${PAGE}?range=r2`, ROUTES, READER);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges/r2'));
  });

  it('gives the focus back to "Edit" after Cancel and after Save', async () => {
    const page = await edit();
    page.button('common.cancel')!.focus();
    await page.click('common.cancel');
    expect(document.activeElement).toBe(page.button('definitions.actions.edit'));

    await page.click('definitions.actions.edit');
    page.type('nameAr', 'اسم آخر');
    page.button('common.save')!.focus();
    page.submit();
    page.put().flush(saved(0, 36, { nameAr: 'اسم آخر', version: 8 }));
    await page.flush();
    expect(page.button('common.save')).toBeUndefined();
    expect(document.activeElement).toBe(page.button('definitions.actions.edit'));
  });

  it('has no state action while it is edited', async () => {
    const page = await open(MAINTAINER);
    const actions = ['deactivate', 'review', 'delete'].map((a) => `definitions.actions.${a}`);
    for (const action of actions) expect(page.button(action)).toBeDefined();
    await page.click('definitions.actions.edit');
    for (const action of actions) expect(page.button(action)).toBeUndefined();
  });

  it('is deactivated, and waits with editing until it is read again', async () => {
    const page = await open(MAINTAINER);
    await page.click('definitions.actions.deactivate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${API}/r1/deactivate` }).flush({});
    await page.tick();
    page.button('definitions.actions.edit')!.focus();
    expectFocusWaitsOn('definitions.actions.edit');
    await page.flush({ details: saved(0, 36, { isActive: false }) });
    expect(canBePressed(expectFocusOn('definitions.actions.edit'))).toBe(true);
    expect(page.button('definitions.actions.activate')).toBeDefined();
    expect(page.el.querySelector('.summary')!.textContent).toContain('status.inactive');
  });

  it('can be deleted only when nothing uses it, and then shows the list', async () => {
    const used = await open(MAINTAINER, { used: 1 });
    expect(used.button('definitions.actions.delete')).toBeUndefined();
    expect(used.el.textContent).toContain('definitions.usage.cannotDelete');
    TestBed.resetTestingModule();

    const page = await open(MAINTAINER);
    await page.click('definitions.actions.delete');
    await page.accept();
    page.http.expectOne({ method: 'DELETE', url: `${API}/r1` }).flush(null);
    await page.tick();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/catalog/age-ranges'));
  });

  it('offers delete by the permission to delete, not by the one to manage', async () => {
    const config = {
      ...AGE_RANGES,
      permissions: { ...AGE_RANGES.permissions, delete: 'catalog.delete' },
    };
    const as = async (permissions: string[]) => {
      const page = await open(permissions, {}, { config });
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

  describe('on a phone', () => {
    const DELETES = 'catalog.delete';
    const config = {
      ...AGE_RANGES,
      permissions: { ...AGE_RANGES.permissions, delete: DELETES },
    };
    const textsOf = (elements: Iterable<Element>) =>
      [...elements].map((e) => e.textContent!.trim().replace('definitions.actions.', ''));

    async function openOnAPhone(permissions: string[]) {
      const width = new BehaviorSubject({ matches: true });
      TestBed.overrideProvider(BreakpointObserver, { useValue: { observe: () => width } });
      const page = await open(permissions, {}, { config });
      return {
        ...page,
        width,
        inBar: () => textsOf(page.el.querySelectorAll('app-page-header [actions] :is(a, button)')),
        inMore: async () => {
          await page.click('common.more');
          return textsOf(document.querySelectorAll('[mat-menu-item]'));
        },
      };
    }

    it('keeps "Edit" in the title bar, and has the others in the menu "More" with "Delete" last', async () => {
      const page = await openOnAPhone([...MAINTAINER, DELETES]);
      expect(page.inBar()).toEqual(['edit', 'common.more']);
      expect(await page.inMore()).toEqual(['review', 'deactivate', 'delete']);
    });

    it('keeps an open menu as it is while the phone is turned', async () => {
      const page = await openOnAPhone([...MAINTAINER, DELETES]);
      await page.inMore();
      const items = () => [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
      const shown = () =>
        items().map((item) => [item.textContent, !!item.querySelector('mat-icon')]);
      const before = shown();
      const [review] = items();
      review.focus();
      page.width.next({ matches: false });
      await page.tick();
      expect(shown()).toEqual(before);
      expect(document.activeElement).toBe(review);
    });

    it('has the button focused after a question from the menu when the phone was turned', async () => {
      const page = await openOnAPhone([...MAINTAINER, DELETES]);
      await page.inMore();
      const items = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
      items.find((item) => item.textContent!.includes('deactivate'))!.click();
      await page.tick();
      page.width.next({ matches: false });
      await page.tick();
      document.querySelector<HTMLElement>('mat-dialog-actions button')!.click();
      await vi.waitFor(async () => {
        await page.tick();
        expect(document.querySelector('mat-dialog-container')).toBeNull();
        expect(document.activeElement).toBe(page.button('definitions.actions.deactivate'));
      });
    });

    it('needs no menu for who may only delete', async () => {
      const page = await openOnAPhone([...READER, DELETES]);
      expect(page.inBar()).toEqual(['delete']);
    });
  });

  it('opens for editing at the address of the form, and leaves that address on cancel', async () => {
    const page = await open(MAINTAINER, {}, { url: `${PAGE}/edit` });
    expect(page.el.querySelector('#attr-endMonths')).not.toBeNull();
    await page.click('common.cancel');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(PAGE));
  });

  it('shows another range when only the id in the address changes', async () => {
    const page = await open(READER);
    await TestBed.inject(Router).navigateByUrl('/catalog/age-ranges/r2');
    await page.tick();
    page.http
      .expectOne((r) => r.url === API)
      .flush({ items: ALL, page: 1, pageSize: 100, totalCount: 3 });
    page.http.expectOne(`${API}/r2/links`).flush(NO_LINKS);
    page.http
      .expectOne(`${API}/r2`)
      .flush(detailsOf('r2', 'age_range', { attributes: { startMonths: 36, endMonths: 72 } }));
    await page.tick();
    expect(page.values()[0]).toBe('r2 ar');
  });

  it('adds a range in months, and names the range it overlaps', async () => {
    const page = await open(MAINTAINER, {}, { url: '/catalog/age-ranges/new' });
    page.type('code', 'R9');
    page.type('nameAr', 'فئة');
    page.type('nameEn', 'Range');
    page.submit();
    expect(page.el.querySelectorAll('.error')).toHaveLength(2);
    page.type('attr-startMonths', '60');
    page.type('attr-endMonths', '84');
    expect(page.effect()).toBe('catalog.errors.age_ranges.overlap');
    page.type('attr-startMonths', '72');
    expect(page.effect()).toBe('catalog.ageRanges.newAges');
    page.submit();
    const post = page.http.expectOne({ method: 'POST', url: API });
    expect(post.request.body).toMatchObject({
      code: 'R9',
      attributes: { startMonths: 72, endMonths: 84 },
    });
    post.flush(saved(72, 84));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(PAGE));
    expect(document.querySelector('mat-dialog-container')).toBeNull();
  });

  it('offers no history any more once the API refused it', async () => {
    const page = await open([...READER, 'audit.view']);
    await page.click('audit.history');
    page.http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush(null, { status: 403, statusText: 'Forbidden' });
    page.harness.detectChanges();
    expect(page.el.textContent).not.toContain('audit.history');
    expect(page.el.querySelector('app-load-failed')).toBeNull();
  });

  it('shows the history, the default marks included, to who may read the audit', async () => {
    const page = await open([...READER, 'audit.view']);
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
      [...c.querySelectorAll('strong, .muted > app-sentence')].map((part) => part.textContent),
    );
    expect(changes).toEqual([['audit.fields.TemplateId', 't1 ar', 't2 ar']]);
  });
});
