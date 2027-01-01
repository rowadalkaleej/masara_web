import { By } from '@angular/platform-browser';
import { canBePressed, expectFocusNotNowOn, expectFocusWaitsOn } from '@shared/testing';
import { MAINTAINER, READER, openCatalog, summary } from '../testing/open-catalog';
import { StandardSetPage } from './standard-set-page';

const API = '/api/v1/catalog';
const entry = (id: string, attributes = {}) => ({
  ...summary(id, ''),
  isReviewed: false,
  attributes,
});
const DISCIPLINES = [summary('slt', 'discipline'), summary('ot', 'discipline')];
const kinds = (
  skillItems = [entry('i1', { discipline: 'slt' }), entry('i2', { discipline: 'ot' })],
) => ({
  kinds: [
    { type: 'catalog.discipline', segment: 'disciplines', entries: [entry('slt')] },
    { type: 'catalog.skill_item', segment: 'skill-items', entries: skillItems },
  ],
});

describe('StandardSetPage', () => {
  async function open(permissions: string[]) {
    const page = await openCatalog(
      '/catalog/standard-set',
      [{ path: 'catalog/standard-set', component: StandardSetPage }],
      permissions,
    );
    const { harness, http, el } = page;
    const flushSet = async (body: object = kinds()) => {
      harness.detectChanges();
      http.expectOne(`${API}/standard-set`).flush(body);
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    http
      .expectOne((r) => r.url === `${API}/disciplines/lookup` && r.params.get('limit') === '500')
      .flush(DISCIPLINES);
    await flushSet();
    const openSkillItems = async () => {
      el.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const codes = () => [...el.querySelectorAll('tbody a.mono')].map((a) => a.textContent!.trim());
    const pick = (ids: string[]) => {
      harness.fixture.debugElement
        .query(By.css('app-definition-picker'))
        .triggerEventHandler('ngModelChange', ids);
      harness.detectChanges();
    };
    const add = () => {
      el.querySelector<HTMLButtonElement>('button.add')!.click();
      harness.detectChanges();
    };
    return { ...page, flushSet, openSkillItems, codes, pick, add };
  }

  it('lists the marked entries by entry kind, each with its badge', async () => {
    const { el, openSkillItems, codes } = await open(READER);
    expect(el.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(codes()).toEqual(['SLT']);
    expect(el.textContent).toContain('definitions.review.notReviewed');

    await openSkillItems();
    expect(codes()).toEqual(['I1', 'I2']);
    expect(el.querySelector('tbody tr')!.textContent).toContain('slt ar');
    expect(el.querySelector('a[href="/catalog/skill-items/i1"]')).not.toBeNull();
  });

  it('lists services, accommodations and tools under their own kinds', async () => {
    const { el, http, harness, flushSet } = await open(MAINTAINER);
    el.querySelector<HTMLButtonElement>('button[aria-label="common.remove SLT"]')!.click();
    http
      .expectOne((r) => r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    await flushSet({
      kinds: ['service', 'accommodation', 'tool'].map((key) => ({
        type: `catalog.${key}`,
        segment: `${key}s`,
        entries: [entry(`${key}1`)],
      })),
    });
    const tabs = [...el.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((t) => t.textContent!.trim())).toEqual([
      'definitions.types.catalog_service (1)',
      'definitions.types.catalog_accommodation (1)',
      'definitions.types.catalog_tool (1)',
    ]);
    for (const [i, key] of ['service', 'accommodation', 'tool'].entries()) {
      tabs[i].click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(el.querySelector(`a[href="/catalog/${key}s/${key}1"]`)).not.toBeNull();
      expect(
        harness.fixture.debugElement
          .query(By.css('app-definition-picker'))
          .componentInstance.type(),
      ).toBe(`catalog.${key}`);
    }
  });

  it('lists session forms under their own kind', async () => {
    const { el, http, flushSet } = await open(MAINTAINER);
    el.querySelector<HTMLButtonElement>('button[aria-label="common.remove SLT"]')!.click();
    http
      .expectOne((r) => r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    await flushSet({
      kinds: [{ type: 'catalog.session_form', segment: 'session-forms', entries: [entry('f1')] }],
    });
    expect(el.querySelector('[role="tab"]')!.textContent!.trim()).toBe(
      'definitions.types.catalog_session_form (1)',
    );
    expect(el.querySelector('a[href="/catalog/session-forms/f1"]')).not.toBeNull();
  });

  it('gives a reader no way to add or remove', async () => {
    const { el } = await open(READER);
    expect(el.querySelector('app-definition-picker')).toBeNull();
    expect(el.querySelector('tbody button')).toBeNull();
    expect(el.querySelector('.readonly')).not.toBeNull();
  });

  it('shows the standard skill items of one discipline', async () => {
    const { harness, openSkillItems, codes } = await open(READER);
    await openSkillItems();
    harness.fixture.debugElement
      .query(By.css('mat-select'))
      .triggerEventHandler('ngModelChange', 'ot');
    harness.detectChanges();
    expect(codes()).toEqual(['I2']);
  });

  it('adds the picked entries and reads the set again', async () => {
    const { http, el, openSkillItems, codes, pick, add, flushSet } = await open(MAINTAINER);
    await openSkillItems();
    pick(['i3', 'i4']);
    el.querySelector<HTMLElement>('button.add')!.focus();
    add();
    for (const id of ['i3', 'i4']) {
      http
        .expectOne((r) => r.method === 'PUT' && r.url === `${API}/standard-set/${id}`)
        .flush(null, { status: 204, statusText: 'No Content' });
    }
    await flushSet(kinds([entry('i3'), entry('i4')]));
    expect(codes()).toEqual(['I3', 'I4']);
    expectFocusNotNowOn('catalog.standardSet.add', 'common.nothingChosen');
  });

  it('keeps the entries that could not be added in the picker', async () => {
    const { http, harness, pick, add, flushSet } = await open(MAINTAINER);
    pick(['ot', 'gone']);
    add();
    http
      .expectOne((r) => r.method === 'PUT' && r.url === `${API}/standard-set/ot`)
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne((r) => r.method === 'PUT' && r.url === `${API}/standard-set/gone`)
      .flush(
        { code: 'catalog.standard_set.entry_not_found' },
        { status: 404, statusText: 'Not Found' },
      );
    await flushSet();
    const lookup = http.expectOne((r) => r.params.get('ids') === 'gone');
    lookup.flush([summary('gone', 'discipline')]);
    harness.detectChanges();
    expect(harness.fixture.nativeElement.querySelector('[data-code="GONE"]')).not.toBeNull();
  });

  it('keeps what could not be added on its own tab when another one was opened meanwhile', async () => {
    const page = await open(MAINTAINER);
    const picked = () =>
      page.harness.fixture.debugElement
        .query(By.css('app-definition-picker'))
        .componentInstance.selected()
        .map((s: { id: string }) => s.id);
    page.pick(['gone']);
    await page.tick();
    page.add();
    await page.openSkillItems();
    page.http
      .expectOne((r) => r.method === 'PUT' && r.url === `${API}/standard-set/gone`)
      .flush(
        { code: 'catalog.standard_set.entry_not_found' },
        { status: 404, statusText: 'Not Found' },
      );
    await page.flushSet();
    await page.tick();
    page.http.expectNone((r) => r.url === `${API}/skill-items/lookup` && r.params.has('ids'));
    expect(canBePressed(page.el.querySelector('button.add')!)).toBe(false);

    page.el.querySelectorAll<HTMLElement>('[role="tab"]')[0].click();
    await page.tick();
    page.http
      .match((r) => r.url === `${API}/disciplines/lookup` && r.params.get('ids') === 'gone')
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush([summary('gone', 'discipline')]));
    await page.tick();
    expect(picked()).toEqual(['gone']);
  });

  it('shows that it is loading', async () => {
    const { el } = await openCatalog(
      '/catalog/standard-set',
      [{ path: 'catalog/standard-set', component: StandardSetPage }],
      READER,
    );
    expect(el.querySelector('app-skeleton')).not.toBeNull();
  });

  it('says that the set could not be loaded instead of showing an empty one, and tries again', async () => {
    const { http, harness, el, codes, flushSet } = await open(MAINTAINER);
    el.querySelector<HTMLButtonElement>('button[aria-label="common.remove SLT"]')!.click();
    http
      .expectOne((r) => r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    harness.detectChanges();
    http
      .expectOne(`${API}/standard-set`)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    harness.detectChanges();
    expect(el.querySelector('.alert-danger[role="alert"]')!.textContent).toContain(
      'common.loadFailed',
    );
    expect(el.querySelector('mat-tab-group')).toBeNull();

    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await flushSet();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(codes()).toEqual(['SLT']);
  });

  it('gives the focus of a removed entry to the next one, and after the last one to the title of the page', async () => {
    const { harness, http, el, flushSet, openSkillItems } = await open(MAINTAINER);
    await openSkillItems();
    const remove = (code: string) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="common.remove ${code}"]`)!;
    const deleted = () =>
      http
        .expectOne((r) => r.method === 'DELETE')
        .flush(null, { status: 204, statusText: 'No Content' });
    remove('I1').focus();
    remove('I1').click();
    harness.detectChanges();
    expectFocusWaitsOn('common.remove I1');
    deleted();
    await flushSet(kinds([entry('i2', { discipline: 'ot' })]));
    expect(document.activeElement).toBe(remove('I2'));

    remove('I2').click();
    deleted();
    await flushSet(kinds([]));
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });

  it('removes an entry and reads the set again', async () => {
    const { http, el, codes, flushSet } = await open(MAINTAINER);
    el.querySelector<HTMLButtonElement>('button[aria-label="common.remove SLT"]')!.click();
    http
      .expectOne((r) => r.method === 'DELETE' && r.url === `${API}/standard-set/slt`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await flushSet({
      kinds: [{ type: 'catalog.discipline', segment: 'disciplines', entries: [] }],
    });
    expect(codes()).toEqual([]);
    expect(el.textContent).toContain('catalog.standardSet.empty');
  });
});
