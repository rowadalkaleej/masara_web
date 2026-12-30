import { By } from '@angular/platform-browser';
import { DefinitionScreenConfig } from '@shared';
import { catalogRoutes } from '../catalog.routes';
import { CATALOG_DEFINITION_TYPES } from '../catalog.types';
import { MAINTAINER, READER, listItem, openCatalog, summary } from '../testing/open-catalog';
import * as configs from './catalog-configs';

const API = '/api/v1/catalog';
const open = (url: string, permissions: string[]) =>
  openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], permissions);
type Page = Awaited<ReturnType<typeof open>>;

const errorsIn = (page: Page) =>
  [...page.el.querySelectorAll('.error')].map((e) => e.textContent!.trim());

async function render(page: Page) {
  page.harness.detectChanges();
  await page.harness.fixture.whenStable();
  page.harness.detectChanges();
}

async function openSelect(page: Page, id: string) {
  page.el.querySelector<HTMLElement>(`[id="${id}"] .mat-mdc-select-trigger`)!.click();
  await render(page);
  return [...document.querySelectorAll<HTMLElement>('mat-option')];
}

async function choose(page: Page, id: string, option: string) {
  (await openSelect(page, id)).find((o) => o.textContent!.includes(option))!.click();
  await render(page);
}

/** The new entry form of a kind, with its code and names filled in. */
async function create(segment: string) {
  const page = await open(`/catalog/${segment}/new`, MAINTAINER);
  page.type('code', 'NEW');
  page.type('nameAr', 'جديد');
  page.type('nameEn', 'New');
  const post = () =>
    page.http.expectOne((r) => r.method === 'POST' && r.url === `${API}/${segment}`).request.body;
  const refused = () => page.http.expectNone((r) => r.method === 'POST');
  return { ...page, post, refused };
}

async function list(segment: string, type: string, attributes: Record<string, unknown>) {
  const page = await open(`/catalog/${segment}`, READER);
  const flush = async () => {
    const request = await page.requestTo(`${API}/${segment}`);
    request.flush({
      items: [listItem('e1', type, { attributes })],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    page.harness.detectChanges();
    return request.request.params;
  };
  await flush();
  const row = () => page.el.querySelector('tbody tr')!.textContent!;
  return { ...page, flush, row };
}

describe('service screens', () => {
  const speech = { mode: 'Both', sessionMinutes: 45, sessionsPerWeek: 2 };

  it('saves a service with its mode, session length and sessions per week', async () => {
    const page = await create('services');
    await choose(page, 'attr-mode', 'serviceModes.Group');
    page.type('attr-sessionMinutes', '30');
    page.type('attr-sessionsPerWeek', '3');
    page.submit();
    expect(page.post()).toMatchObject({
      code: 'NEW',
      nameAr: 'جديد',
      nameEn: 'New',
      attributes: { mode: 'Group', sessionMinutes: 30, sessionsPerWeek: 3 },
    });
  });

  it('offers individual, group and both, and no other mode', async () => {
    const page = await create('services');
    const options = await openSelect(page, 'attr-mode');
    expect(options.map((o) => o.textContent!.trim())).toEqual([
      'catalog.values.serviceModes.Individual',
      'catalog.values.serviceModes.Group',
      'catalog.values.serviceModes.Both',
    ]);
  });

  it('asks for the mode', async () => {
    const page = await create('services');
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.refused();
  });

  it('saves a support service that is given without sessions', async () => {
    const page = await create('services');
    await choose(page, 'attr-mode', 'serviceModes.Individual');
    page.submit();
    const { attributes } = page.post() as { attributes: Record<string, unknown> };
    expect(attributes['mode']).toBe('Individual');
    expect(attributes['sessionMinutes'] ?? null).toBeNull();
    expect(attributes['sessionsPerWeek'] ?? null).toBeNull();
  });

  it.each([
    ['sessionMinutes', 'sessionsPerWeek'],
    ['sessionsPerWeek', 'sessionMinutes'],
  ])('asks at its field for the default that is missing beside %s', async (given, missing) => {
    const page = await create('services');
    await choose(page, 'attr-mode', 'serviceModes.Individual');
    page.type(`attr-${given}`, '5');
    page.submit();
    const post = () => page.http.expectOne((r) => r.method === 'POST');
    post().flush(
      {
        code: 'validation.failed',
        errors: [{ field: `attributes.${missing}`, code: 'validation.required' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await render(page);
    const field = page.el.querySelector(`[id="attr-${missing}"]`)!.closest('app-form-field')!;
    expect(field.querySelector('.error')!.textContent!.trim()).toBe('validation.required');
    expect(errorsIn(page)).toHaveLength(1);

    // Neither is right too: the error does not hold back the next save.
    page.type(`attr-${given}`, '');
    page.submit();
    expect(post().request.body.attributes).toEqual({ mode: 'Individual' });
  });

  it.each([
    ['attr-sessionMinutes', '4'],
    ['attr-sessionMinutes', '241'],
    ['attr-sessionsPerWeek', '0'],
    ['attr-sessionsPerWeek', '51'],
  ])('refuses %s of %s', async (field, value) => {
    const page = await create('services');
    await choose(page, 'attr-mode', 'serviceModes.Both');
    page.type('attr-sessionMinutes', '45');
    page.type('attr-sessionsPerWeek', '2');
    page.type(field, value);
    page.submit();
    expect(errorsIn(page)).toHaveLength(1);
    page.refused();
  });

  it('lists services with their mode and defaults, and filters by mode', async () => {
    const page = await list('services', 'service', speech);
    expect(page.row()).toContain('catalog.values.serviceModes.Both');
    expect(page.row()).toContain('45');
    expect(page.row()).toContain('definitions.review.notReviewed');

    [...page.el.querySelectorAll<HTMLElement>('.filter')]
      .find((f) => f.textContent!.includes('catalog.fields.mode'))!
      .querySelector<HTMLElement>('.mat-mdc-select-trigger')!
      .click();
    await render(page);
    [...document.querySelectorAll<HTMLElement>('mat-option')]
      .find((o) => o.textContent!.includes('serviceModes.Group'))!
      .click();
    await render(page);
    expect((await page.flush()).get('mode')).toBe('Group');
  });

  it('holds no group members and no group goals', () => {
    expect(configs.SERVICES.fields.map((f) => f.key)).toEqual([
      'mode',
      'sessionMinutes',
      'sessionsPerWeek',
      'planTypes',
      'assistiveTools',
      'ageRanges',
    ]);
  });
});

describe('accommodation screens', () => {
  it('offers the six types, and no other', async () => {
    const page = await create('accommodations');
    const options = await openSelect(page, 'attr-type');
    expect(options.map((o) => o.textContent!.trim())).toEqual(
      ['Curriculum', 'TeachingMethod', 'ClassroomEnvironment', 'Homework', 'Tests']
        .concat('AssistiveTechnology')
        .map((type) => `catalog.values.accommodationTypes.${type}`),
    );
  });

  it('asks for the type, then saves the accommodation with it', async () => {
    const page = await create('accommodations');
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.refused();

    await choose(page, 'attr-type', 'accommodationTypes.Homework');
    page.submit();
    expect(page.post()).toMatchObject({ code: 'NEW', attributes: { type: 'Homework' } });
  });

  it('lists accommodations with their type', async () => {
    const page = await list('accommodations', 'accommodation', { type: 'Tests' });
    expect(page.row()).toContain('catalog.values.accommodationTypes.Tests');
    expect(page.row()).toContain('definitions.review.notReviewed');
  });
});

describe('tool screens', () => {
  it('asks for the discipline whose section the tool is used in', async () => {
    const page = await create('tools');
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.refused();

    page.harness.fixture.debugElement
      .query(By.css('app-definition-picker'))
      .componentInstance.onChange('slt');
    page.submit();
    expect(page.post()).toMatchObject({ code: 'NEW', attributes: { discipline: 'slt' } });
  });

  it('lists tools with their discipline, and reads the tools of one discipline', async () => {
    const page = await list('tools', 'tool', { discipline: 'slt' });
    page.http
      .expectOne((r) => r.url === `${API}/disciplines/lookup` && r.params.get('ids') === 'slt')
      .flush([summary('slt', 'discipline')]);
    page.harness.detectChanges();
    expect(page.row()).toContain('slt en');

    page.harness.fixture.debugElement
      .query(By.css('app-definition-picker'))
      .triggerEventHandler('ngModelChange', 'slt');
    page.harness.detectChanges();
    expect((await page.flush()).get('discipline')).toBe('slt');
  });

  it('has no skill items, and is no skill item', () => {
    expect(configs.TOOLS.fields.map((f) => f.key)).toEqual(['discipline']);
    expect(configs.TOOLS.children).toBeUndefined();
    expect(configs.SKILL_ITEMS.parent!.types).not.toContain(configs.TOOLS.type);
  });
});

describe('the former intervention types', () => {
  it('are services wherever another list links to them', () => {
    const target = (config: DefinitionScreenConfig, key: string) =>
      config.fields.find((f) => f.key === key)!.targetType;
    expect(target(configs.PLAN_TYPES, 'interventions')).toBe('catalog.service');
    expect(target(configs.ASSISTIVE_TOOLS, 'interventionTypes')).toBe('catalog.service');
  });

  it('have no screen, no picker and no link on the first page of the catalog', async () => {
    expect(CATALOG_DEFINITION_TYPES.map((t) => t.type)).not.toContain('catalog.intervention_type');
    expect(JSON.stringify(catalogRoutes)).not.toContain('intervention-types');
    const { el } = await open('/catalog', MAINTAINER);
    const links = [...el.querySelectorAll('app-catalog-start a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/catalog/services');
    expect(links.filter((href) => href!.includes('intervention'))).toEqual([]);
  });
});
