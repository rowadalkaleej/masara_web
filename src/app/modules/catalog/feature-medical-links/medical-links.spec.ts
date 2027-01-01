import { By } from '@angular/platform-browser';
import { DefinitionSummary } from '@shared';
import { expectFocusNotNowOn, expectFocusWaitsOn } from '@shared/testing';
import { catalogRoutes } from '../catalog.routes';
import { MAINTAINER, READER, detailsOf, openCatalog, summary } from '../testing/open-catalog';

const API = '/api/v1/catalog';

/** The kinds in the API's order, each with its route and a way to name its tab. */
const KINDS = [
  ['specialization', 'specializations'],
  ['discipline', 'disciplines'],
  ['skill_item', 'skill-items'],
  ['tool', 'tools'],
  ['service', 'services'],
  ['accommodation', 'accommodations'],
  ['session_form', 'session-forms'],
] as const;
type Kind = (typeof KINDS)[number][0];

const linked = (id: string, isInherited = false, extra = {}) => ({
  ...summary(id, ''),
  isReviewed: true,
  attributes: {},
  isInherited,
  ...extra,
});
const links = (entries: Partial<Record<Kind, object[]>> = {}, warnings: string[] = []) => ({
  kinds: KINDS.map(([kind, segment]) => ({
    type: `catalog.${kind}`,
    segment,
    entries: entries[kind] ?? [],
  })),
  warnings,
});

async function open(
  permissions: string[],
  body: object | null = links(),
  segment: 'medical-diagnoses' | 'medical-categories' = 'medical-diagnoses',
  warnings: string[] = [],
  translated?: Parameters<typeof openCatalog>[3],
) {
  const url = `${API}/${segment}/e1`;
  const page = await openCatalog(
    `/catalog/${segment}/e1`,
    [{ path: 'catalog', children: catalogRoutes }],
    permissions,
    translated,
  );
  const { http, harness, el } = page;
  const render = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const type = segment === 'medical-diagnoses' ? 'medical_diagnosis' : 'medical_category';
  const flushEntry = async (found: string[] = []) => {
    await page.tick();
    http.expectOne(url).flush(detailsOf('e1', type, { warnings: found }));
    http.expectOne(`${url}/usage`).flush([]);
    http.match((r) => r.url === `${API}/medical-diagnoses/lookup`).forEach((r) => r.flush([]));
    await render();
  };
  await flushEntry(warnings);
  const read = http.expectOne(`${url}/links`);
  if (body) read.flush(body);
  else read.flush(null, { status: 503, statusText: 'Service Unavailable' });
  await render();

  const tabs = () =>
    [...el.querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.textContent!.trim());
  const openTab = async (label: string) => {
    [...el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes(label))!
      .click();
    await render();
  };
  const row = (code: string) =>
    [...el.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes(code));
  const picker = () => harness.fixture.debugElement.query(By.css('app-definition-picker'));
  const pick = async (...entries: DefinitionSummary[]) => {
    for (const value of entries) picker().componentInstance.pick({ option: { value } });
    await render();
  };
  const add = () => {
    el.querySelector<HTMLButtonElement>('button.add')!.click();
    harness.detectChanges();
  };
  const linkRequest = (method: 'PUT' | 'DELETE', id: string) =>
    http.expectOne({ method, url: `${url}/links/${id}` });
  const refused = () =>
    [...el.querySelectorAll('.refused')].map((r) => r.textContent!.replace(/\s+/g, ' ').trim());
  return {
    ...page,
    url,
    render,
    flushEntry,
    tabs,
    openTab,
    row,
    picker,
    pick,
    add,
    linkRequest,
    refused,
  };
}

const TOOLS = 'definitions.types.catalog_tool';
const FORMS = 'definitions.types.catalog_session_form';

describe('the links of a category or diagnosis', () => {
  it.each(['medical-diagnoses', 'medical-categories'] as const)(
    'are in one tab per linked kind, with how many there are: %s',
    async (segment) => {
      const { tabs } = await open(READER, links({ tool: [linked('t1'), linked('t2')] }), segment);
      expect(tabs().filter((t) => t.includes('('))).toEqual([
        'catalog.fields.requiredSpecializations (0)',
        'definitions.types.catalog_discipline (0)',
        'definitions.types.catalog_skill_item (0)',
        'definitions.types.catalog_tool (2)',
        'definitions.types.catalog_service (0)',
        'definitions.types.catalog_accommodation (0)',
        'definitions.types.catalog_session_form (0)',
      ]);
    },
  );

  it('open the linked entry', async () => {
    const { el, openTab } = await open(READER, links({ tool: [linked('t1')] }));
    await openTab(TOOLS);
    expect(el.querySelector('tbody a[href="/catalog/tools/t1"]')).not.toBeNull();
  });

  it('are marked when inherited, and then have no remove action', async () => {
    const { row, openTab } = await open(
      MAINTAINER,
      links({ tool: [linked('t1', true), linked('t2')] }),
    );
    await openTab(TOOLS);
    expect(row('T1')!.textContent).toContain('catalog.links.inherited');
    expect(row('T1')!.querySelector('button')).toBeNull();
    expect(row('T2')!.textContent).not.toContain('catalog.links.inherited');
    expect(row('T2')!.querySelector('button')).not.toBeNull();
  });

  it('give a reader nothing to change', async () => {
    const { el, openTab, picker } = await open(READER, links({ tool: [linked('t1')] }));
    await openTab(TOOLS);
    expect(picker()).toBeNull();
    expect(el.querySelector('tbody button')).toBeNull();
  });

  it('are not offered again, the inherited ones included', async () => {
    const { picker, openTab } = await open(
      MAINTAINER,
      links({ tool: [linked('t1', true), linked('t2')] }),
    );
    await openTab(TOOLS);
    expect(picker().componentInstance.type()).toBe('catalog.tool');
    expect(picker().componentInstance.exclude()).toEqual(['t1', 't2']);
  });

  it('are added one after the other, since each is an edit of the same entry', async () => {
    const page = await open(MAINTAINER);
    await page.openTab(TOOLS);
    await page.pick(summary('t1', 'tool'), summary('t2', 'tool'));
    page.el.querySelector<HTMLElement>('button.add')!.focus();
    page.add();
    const first = page.linkRequest('PUT', 't1');
    page.http.expectNone(`${page.url}/links/t2`);
    first.flush(links({ tool: [linked('t1')] }));
    page.linkRequest('PUT', 't2').flush(links({ tool: [linked('t1'), linked('t2')] }));
    await page.flushEntry();
    expect(page.tabs()).toContain(`${TOOLS} (2)`);
    expect(page.row('T2')).toBeDefined();
    expect(page.picker().componentInstance.selected()).toEqual([]);
    expectFocusNotNowOn('catalog.links.add', 'common.nothingChosen');
  });

  it('are removed from their tab', async () => {
    const page = await open(MAINTAINER, links({ tool: [linked('t1')] }));
    await page.openTab(TOOLS);
    page.row('T1')!.querySelector<HTMLButtonElement>('button')!.click();
    page.linkRequest('DELETE', 't1').flush(links());
    await page.flushEntry();
    expect(page.row('T1')).toBeUndefined();
    expect(page.tabs()).toContain(`${TOOLS} (0)`);
  });

  it('give the focus of a removed one to the next one, and after the last one to the title of the page', async () => {
    const page = await open(MAINTAINER, links({ tool: [linked('t1'), linked('t2')] }));
    await page.openTab(TOOLS);
    const remove = (code: string) => page.row(code)!.querySelector<HTMLButtonElement>('button')!;
    remove('T1').focus();
    remove('T1').click();
    await page.render();
    expectFocusWaitsOn('common.remove T1');
    page.linkRequest('DELETE', 't1').flush(links({ tool: [linked('t2')] }));
    await page.flushEntry();
    expect(document.activeElement).toBe(remove('T2'));

    remove('T2').click();
    page.linkRequest('DELETE', 't2').flush(links());
    await page.flushEntry();
    expect(document.activeElement).toBe(page.el.querySelector('h1'));
  });

  it('say who a session form is already linked to, and keep it chosen', async () => {
    const page = await open(MAINTAINER, links(), 'medical-diagnoses', [], {
      language: 'ar',
      translations: {
        'catalog.errors.medical_links.session_form_linked': 'مرتبط بـ«{{name}}» بالفعل.',
      },
    });
    await page.openTab(FORMS);
    await page.pick(summary('f1', 'session_form'), summary('f2', 'session_form'));
    page.add();
    page.linkRequest('PUT', 'f1').flush(
      {
        code: 'catalog.medical_links.session_form_linked',
        linkedTo: { id: 'c9', code: 'HEARING', nameAr: 'السمع', nameEn: 'Hearing' },
      },
      { status: 409, statusText: 'Conflict' },
    );
    page.linkRequest('PUT', 'f2').flush(links({ session_form: [linked('f2')] }));
    await page.tick();
    page.http.expectOne(`${page.url}/links`).flush(links({ session_form: [linked('f2')] }));
    await page.flushEntry();
    expect(page.refused()).toHaveLength(1);
    expect(page.refused()[0]).toContain('F1');
    expect(page.refused()[0]).toMatch(/مرتبط بـ«السمع» بالفعل\.$/);
    expect(page.picker().componentInstance.selected()).toMatchObject([{ id: 'f1' }]);
  });

  it('say that the shared default form is linked to nothing', async () => {
    const page = await open(MAINTAINER);
    await page.openTab(FORMS);
    await page.pick(summary('f0', 'session_form'));
    page.add();
    page.linkRequest('PUT', 'f0').flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'attributes.diagnosis', code: 'validation.not_allowed' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    page.http.expectOne(`${page.url}/links`).flush(links());
    await page.render();
    expect(page.refused()[0]).toContain('catalog.links.sharedDefault');
  });

  it('are read again when a removal is refused', async () => {
    const page = await open(MAINTAINER, links({ tool: [linked('t1')] }));
    await page.openTab(TOOLS);
    page.row('T1')!.querySelector<HTMLButtonElement>('button')!.click();
    page
      .linkRequest('DELETE', 't1')
      .flush({ code: 'catalog.medical_links.inherited' }, { status: 409, statusText: 'Conflict' });
    page.http.expectOne(`${page.url}/links`).flush(links({ tool: [linked('t1', true)] }));
    await page.render();
    expect(page.refused()[0]).toContain('catalog.errors.medical_links.inherited');
    expect(page.row('T1')!.querySelector('button')).toBeNull();
  });

  it('never look empty when they could not be read, and are read again on demand', async () => {
    const page = await open(READER, null);
    expect(page.tabs().filter((t) => t.includes('('))).toEqual([]);
    await page.openTab('catalog.sections.links');
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    page.http.expectOne(`${page.url}/links`).flush(links({ tool: [linked('t1')] }));
    await page.render();
    expect(page.tabs()).toContain(`${TOOLS} (1)`);
    expect(page.tabs()).not.toContain('catalog.sections.links');
  });
});

describe('the warnings of an entry', () => {
  const warnings = (el: HTMLElement) =>
    [...el.querySelectorAll('.alert-warning')].map((w) => w.textContent!.trim());

  it('are shown as warnings, and are gone once the link is there', async () => {
    const page = await open(MAINTAINER, links(), 'medical-diagnoses', ['NoDiscipline']);
    expect(warnings(page.el)).toEqual(['catalog.warnings.NoDiscipline']);
    expect(page.el.querySelector('.alert-danger')).toBeNull();

    await page.openTab('definitions.types.catalog_discipline');
    await page.pick(summary('slt', 'discipline'));
    page.add();
    page.linkRequest('PUT', 'slt').flush(links({ discipline: [linked('slt')] }));
    await page.flushEntry([]);
    expect(warnings(page.el)).toEqual([]);
  });

  async function openEntry(segment: string, type: string, warning: string, permissions: string[]) {
    const page = await openCatalog(
      `/catalog/${segment}/e1`,
      [{ path: 'catalog', children: catalogRoutes }],
      permissions,
    );
    page.http
      .expectOne(`${API}/${segment}/e1`)
      .flush(detailsOf('e1', type, { warnings: [warning] }));
    page.harness.detectChanges();
    return page.el.querySelector('.alert-warning')!;
  }
  const FIXES = [
    ['skill-items', 'skill_item', 'NoObjective', '/catalog/objectives/new?skillItems=e1'],
    ['disciplines', 'discipline', 'NoSessionForm', '/catalog/session-forms/new?discipline=e1'],
  ] as const;

  it.each(FIXES)(
    'open the form that adds what is missing: %s',
    async (segment, type, warning, href) => {
      const shown = await openEntry(segment, type, warning, MAINTAINER);
      expect(shown.textContent).toContain(`catalog.warnings.${warning}`);
      expect(shown.querySelector('a')!.getAttribute('href')).toBe(href);
    },
  );

  it.each(FIXES)('offer a reader no form: %s', async (segment, type, warning) => {
    const shown = await openEntry(segment, type, warning, READER);
    expect(shown.querySelector('a')).toBeNull();
  });

  it.each([
    ['objectives', 'skillItems', 'skill-items', 'skill_item'],
    ['session-forms', 'discipline', 'disciplines', 'discipline'],
  ])('start the new entry with the one that misses it: %s', async (segment, key, of, type) => {
    const page = await openCatalog(
      `/catalog/${segment}/new?${key}=e1`,
      [{ path: 'catalog', children: catalogRoutes }],
      MAINTAINER,
    );
    page.http
      .expectOne((r) => r.url === `${API}/${of}/lookup` && r.params.get('ids') === 'e1')
      .flush([summary('e1', type)]);
    page.harness.detectChanges();
    const picker = page.harness.fixture.debugElement
      .queryAll(By.css('app-definition-picker'))
      .find((p) => p.componentInstance.type() === `catalog.${type}`)!;
    expect(picker.componentInstance.selected()).toMatchObject([{ id: 'e1' }]);
  });
});
