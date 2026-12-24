import { By } from '@angular/platform-browser';
import { definitionRoutes } from '@shared';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import { DISCIPLINES, DOMAINS, SKILL_AREAS, SKILL_ITEMS } from './catalog-configs';

const API = '/api/v1/catalog';
const ROUTES = [
  { path: 'catalog/domains', children: definitionRoutes(DOMAINS) },
  { path: 'catalog/disciplines', children: definitionRoutes(DISCIPLINES) },
  { path: 'catalog/skill-areas', children: definitionRoutes(SKILL_AREAS) },
  { path: 'catalog/skill-items', children: definitionRoutes(SKILL_ITEMS) },
];

const quantity = {
  type: 'Quantity',
  discipline: 'slt',
  unit: { ar: 'كلمات', en: 'words' },
  target: 50,
  direction: 'HigherIsBetter',
};

describe('disciplines, domains, skill areas and skill items screens', () => {
  const open = (url: string, permissions: string[]) => openCatalog(url, ROUTES, permissions);

  /** The edit form of a skill item with these attributes. */
  async function edit(attributes: Record<string, unknown>) {
    const page = await open('/catalog/skill-items/i1/edit', MAINTAINER);
    page.http
      .expectOne(`${API}/skill-items/i1`)
      .flush(detailsOf('i1', 'skill_item', { parentId: 'a1', attributes }));
    page.harness.detectChanges();
    const put = () =>
      page.http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/skill-items/i1`);
    const choose = async (id: string, option: string) => {
      page.el.querySelector<HTMLElement>(`[id="${id}"] .mat-mdc-select-trigger`)!.click();
      page.harness.detectChanges();
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((o) => o.textContent!.includes(option))!
        .click();
      page.harness.detectChanges();
      await page.harness.fixture.whenStable();
      page.harness.detectChanges();
    };
    return { ...page, put, choose };
  }

  it('lists the disciplines with search, the "not reviewed" badge, and add and edit for a maintainer', async () => {
    const { harness, http, el, settle } = await open('/catalog/disciplines', MAINTAINER);
    const search = el.querySelector<HTMLInputElement>('input[aria-label="common.search"]')!;
    search.value = 'speech';
    search.dispatchEvent(new Event('input'));
    await settle();
    const request = http.match((r) => r.url === `${API}/disciplines`).at(-1)!;
    expect(request.request.params.get('search')).toBe('speech');
    request.flush({ items: [listItem('slt', 'discipline')], page: 1, pageSize: 20, totalCount: 1 });
    harness.detectChanges();

    expect(el.textContent).toContain('definitions.review.notReviewed');
    expect(el.querySelector('a[href="/catalog/disciplines/new"]')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('button[aria-label="common.actions SLT"]')!.click();
    harness.detectChanges();
    expect(document.querySelector('a[href="/catalog/disciplines/slt/edit"]')).not.toBeNull();
  });

  it('gives a reader the list only', async () => {
    const list = await open('/catalog/skill-items', READER);
    expect(list.el.querySelector('a[href="/catalog/skill-items/new"]')).toBeNull();
    expect(list.el.querySelector('.readonly')).not.toBeNull();
  });

  it.each(['disciplines', 'skill-areas', 'skill-items', 'domains'])(
    'keeps the %s form from a reader',
    async (segment) => {
      const { el } = await open(`/catalog/${segment}/new`, READER);
      expect(el.textContent).toContain('forbidden');
    },
  );

  it('opens the domain form for a catalog maintainer', async () => {
    const { el } = await open('/catalog/domains/new', MAINTAINER);
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('shows the skill areas of a domain, and the skill items of a skill area', () => {
    expect(DOMAINS.children!.map((c) => c.type)).toContain('catalog.skill_area');
    expect(SKILL_AREAS.parent!.types).toEqual(['catalog.domain']);
    expect(SKILL_AREAS.children!.map((c) => c.type)).toEqual(['catalog.skill_item']);
    expect(SKILL_ITEMS.parent!.types).toEqual(['catalog.skill_area']);
  });

  it('lists skill items with their type and discipline, and filters by discipline', async () => {
    const { harness, http, el, settle } = await open('/catalog/skill-items', READER);
    await settle();
    const url = `${API}/skill-items`;
    http
      .expectOne((r) => r.url === url)
      .flush({
        items: [listItem('i1', 'skill_item', { parentId: 'a1', attributes: quantity })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
    http
      .expectOne((r) => r.url === `${API}/disciplines/lookup` && r.params.get('ids') === 'slt')
      .flush([summary('slt', 'discipline')]);
    harness.detectChanges();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('catalog.values.skillItemTypes.Quantity');
    expect(row).toContain('slt en');

    harness.fixture.debugElement
      .queryAll(By.css('app-definition-picker'))
      .find((p) => p.componentInstance.type() === 'catalog.discipline')!
      .triggerEventHandler('ngModelChange', 'slt');
    harness.detectChanges();
    await settle();
    expect(http.expectOne((r) => r.url === url).request.params.get('discipline')).toBe('slt');
  });

  it('saves a quantity with its unit, target and direction, and without ages', async () => {
    const { submit, put } = await edit(quantity);
    submit();
    expect(put().request.body.attributes).toEqual(quantity);
  });

  it('asks for the unit, the target and the direction of a quantity', async () => {
    const { el, submit, http } = await edit({ type: 'Quantity', discipline: 'slt' });
    submit();
    http.expectNone((r) => r.method === 'PUT');
    expect([...el.querySelectorAll('.error')].map((e) => e.textContent)).toEqual([
      'validation.required',
      'validation.required',
      'validation.required',
    ]);
  });

  it.each(['Rating', 'YesNo'])(
    'saves an item changed from a quantity to %s without unit, target and direction',
    async (type) => {
      const { el, submit, choose, put } = await edit(quantity);
      await choose('attr-type', `skillItemTypes.${type}`);
      for (const key of ['unit', 'target', 'direction']) {
        expect(el.querySelector(`[id="attr-${key}"]`)).toBeNull();
      }
      submit();
      expect(put().request.body.attributes).toEqual({ type, discipline: 'slt' });
    },
  );

  it('asks for the quantity fields again once a rating item becomes a quantity', async () => {
    const { submit, choose, http } = await edit({ type: 'Rating', discipline: 'slt' });
    await choose('attr-type', 'skillItemTypes.Quantity');
    submit();
    http.expectNone((r) => r.method === 'PUT');
  });

  it('saves the ages in months, and tries again after the other end was corrected', async () => {
    const { harness, el, type, submit, put } = await edit({
      type: 'Rating',
      discipline: 'slt',
      ageFromMonths: 48,
      ageToMonths: 36,
    });
    submit();
    put().flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'attributes.ageToMonths', code: 'validation.out_of_range' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();
    expect(el.querySelector('.error')!.textContent).toBe('validation.out_of_range');

    type('attr-ageFromMonths', '24');
    submit();
    expect(put().request.body.attributes).toEqual({
      type: 'Rating',
      discipline: 'slt',
      ageFromMonths: 24,
      ageToMonths: 36,
    });
  });
});
