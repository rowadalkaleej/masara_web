import { DefinitionScreenConfig, definitionRoutes, mayDelete } from '@shared';
import { expectFocusOn } from '@shared/testing';
import { CATALOG_DEFINITION_TYPES } from '../catalog.types';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import * as configs from './catalog-configs';

const MANAGE = 'catalog.special_education.manage';
const HISTORY = 'audit.view';

/**
 * Every entry kind of the special education catalog with the shared screens: a kind added to the configs is tested
 * without a change here. The rating meanings and the kinds with an own details page are tested with their pages.
 */
const KINDS = Object.values(configs)
  .filter((c): c is DefinitionScreenConfig => 'permissions' in c && c.permissions.manage === MANAGE)
  .filter((c) => c !== configs.RATING_MEANINGS && !c.pages?.details)
  .map((config) => ({
    config,
    key: config.type.replace('catalog.', ''),
    route: CATALOG_DEFINITION_TYPES.find((t) => t.type === config.type)!.route,
  }));

describe.each(KINDS)('the life of an entry: $key', ({ config, key, route }) => {
  const api = `/api/v1${route}`;
  // Without a discipline a session form is the shared default one, which has its own test.
  const ownFields = key === 'session_form' ? { attributes: { discipline: 'd1' } } : {};
  const open = (url: string, permissions: string[]) =>
    openCatalog(url, [{ path: route.slice(1), children: definitionRoutes(config) }], permissions);

  async function openList(permissions: string[], extra = {}) {
    const page = await open(route, permissions);
    const flush = async (change = extra) => {
      const request = await page.requestTo(api);
      request.flush({
        items: [listItem('e1', key, { ...ownFields, ...change })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
      page.harness.detectChanges();
      return request.request;
    };
    await flush();
    const menu = () => {
      page.el.querySelector<HTMLButtonElement>('button[aria-label="common.actions E1"]')!.click();
      page.harness.detectChanges();
      return [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
    };
    return { ...page, flush, menu };
  }

  async function openDetails(permissions: string[], extra = {}, usage: object[] = []) {
    const page = await open(`${route}/e1`, permissions);
    const flush = async (change = extra) => {
      await page.tick();
      page.http.expectOne(`${api}/e1`).flush(detailsOf('e1', key, { ...ownFields, ...change }));
      page.http.expectOne(`${api}/e1/usage`).flush(usage);
      page.http.match((r) => r.url.endsWith('/lookup')).forEach((r) => r.flush([]));
      page.harness.detectChanges();
      await page.harness.fixture.whenStable();
      page.harness.detectChanges();
    };
    await flush();
    const actions = () => [...page.el.querySelectorAll<HTMLElement>('.actions a, .actions button')];
    const openTab = async (label: string) => {
      [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
        .find((t) => t.textContent!.includes(label))!
        .click();
      page.harness.detectChanges();
      await page.harness.fixture.whenStable();
      page.harness.detectChanges();
    };
    return { ...page, flush, actions, openTab };
  }

  const texts = (items: Element[]) =>
    items.map((i) => /definitions\.actions\.\w+/.exec(i.textContent!)?.[0].split('.')[2]);
  const click = (items: HTMLElement[], action: string) =>
    items.find((i) => i.textContent!.includes(`definitions.actions.${action}`))!.click();

  it('offers deactivate, mark reviewed and delete in the list', async () => {
    const { el, menu } = await openList(MAINTAINER);
    expect(el.querySelector('tbody')!.textContent).toContain('definitions.review.notReviewed');
    expect(texts(menu())).toEqual(['open', 'edit', 'deactivate', 'review', 'delete']);
  });

  it('shows an inactive entry as inactive, whatever its review mark, and activates it', async () => {
    const page = await openList(MAINTAINER, { isActive: false, isEffectivelyActive: false });
    const row = page.el.querySelector('tbody')!;
    expect(row.textContent).toContain('status.inactive');
    expect(row.textContent).toContain('definitions.review.notReviewed');

    click(page.menu(), 'activate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${api}/e1/activate` }).flush({});
    await page.flush({});
    expect(row.textContent).toContain('status.active');
  });

  it('takes the badge from the list once the entry is reviewed', async () => {
    const page = await openList(MAINTAINER);
    click(page.menu(), 'review');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${api}/e1/review` }).flush({});
    await page.flush({ isReviewed: true });
    expect(page.el.querySelector('tbody')!.textContent).not.toContain('notReviewed');
    expect(texts(page.menu())).not.toContain('review');
  });

  it('gives a reader the state and the badge without any action', async () => {
    const list = await openList(READER);
    expect(list.el.querySelector('tbody')!.textContent).toContain('status.active');
    expect(list.el.querySelector('tbody')!.textContent).toContain('notReviewed');
    expect(texts(list.menu())).toEqual(['open']);
  });

  it('changes the state and the mark on the entry page, each on its own', async () => {
    const page = await openDetails(MAINTAINER);
    const badges = () => page.el.querySelector('.summary')!.textContent!;
    // An action of the kind's own has its own text.
    const own = config.moreActions?.details ? [undefined] : [];
    expect(texts(page.actions())).toEqual(['edit', ...own, 'deactivate', 'review']);
    expect(badges()).toContain('definitions.review.notReviewed');

    click(page.actions(), 'deactivate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${api}/e1/deactivate` }).flush({});
    await page.flush({ isActive: false, isEffectivelyActive: false });
    expect(badges()).toContain('status.inactive');
    expect(badges()).toContain('definitions.review.notReviewed');

    click(page.actions(), 'review');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${api}/e1/review` }).flush({});
    await page.flush({
      isActive: false,
      isEffectivelyActive: false,
      reviewedAt: '2026-12-25T00:00:00Z',
    });
    expect(badges()).toContain('status.inactive');
    expect(badges()).not.toContain('notReviewed');
    expect(texts(page.actions())).toEqual(['edit', ...own, 'activate']);
  });

  it('deletes an entry nothing uses, from its page', async () => {
    const { el, openTab, http, accept } = await openDetails(MAINTAINER);
    await openTab('definitions.tabs.usage');
    expect(el.textContent).toContain('definitions.usage.none');
    click([...el.querySelectorAll<HTMLElement>('button')], 'delete');
    await accept();
    http.expectOne({ method: 'DELETE', url: `${api}/e1` }).flush(null);
  });

  it('has no delete on the page of an entry in use', async () => {
    const used = await openDetails(MAINTAINER, {}, [{ kind: 'catalog.standard_set', count: 1 }]);
    await used.openTab('definitions.tabs.usage');
    expect(used.el.textContent).toContain('definitions.usage.cannotDelete');
    expect(used.el.textContent).not.toContain('definitions.actions.delete');
  });

  it('has no delete for a reader', async () => {
    const { el, openTab } = await openDetails(READER);
    await openTab('definitions.tabs.usage');
    expect(el.textContent).toContain('definitions.usage.none');
    expect(el.textContent).not.toContain('definitions.actions.delete');
  });

  it('shows the history of the entry, its standard set changes included, to who may read the audit', async () => {
    const { el, http, harness, openTab } = await openDetails([...MAINTAINER, HISTORY]);
    await openTab('audit.history');
    const request = http.expectOne((r) => r.url === '/api/v1/audit');
    expect(request.request.params.get('module')).toBe('catalog');
    expect(request.request.params.get('entityId')).toBe('e1');
    expect(request.request.params.has('entity')).toBe(false);
    request.flush({
      items: [
        {
          id: 'r1',
          timestamp: '2026-12-25T10:00:00Z',
          action: 'Update',
          entityName: 'ReferenceDefinition',
          entityId: 'e1',
          module: 'catalog',
          userId: 'u1',
          userEmail: 'layla@example.test',
          oldValues: { Status: 0 },
          newValues: { Status: 1 },
          changedColumns: ['Status'],
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 1,
    });
    harness.detectChanges();
    const row = el.querySelector('app-audit-table tbody tr')!.textContent!;
    expect(row).toContain('layla@example.test');
    const change = [...el.querySelectorAll('app-audit-table .changes .muted > app-sentence')];
    expect(change.map((part) => part.textContent)).toEqual(['status.active', 'status.inactive']);
  });

  it('reads the open history again after an action', async () => {
    const page = await openDetails([...MAINTAINER, HISTORY]);
    await page.openTab('audit.history');
    const history = () => page.http.expectOne((r) => r.url === '/api/v1/audit');
    const none = { items: [], page: 1, pageSize: 10, totalCount: 0 };
    history().flush(none);
    click(page.actions(), 'deactivate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${api}/e1/deactivate` }).flush({});
    await page.flush({ isActive: false });
    history().flush(none);
  });

  it('keeps the history from a reader without the audit permission', async () => {
    const { el } = await openDetails(READER);
    expect(el.textContent).not.toContain('audit.history');
  });
});

describe('the special education kinds', () => {
  it('include the kinds this catalog has', () => {
    expect(KINDS.map((k) => k.key)).toEqual(
      expect.arrayContaining([
        'medical_category',
        'medical_diagnosis',
        'discipline',
        'domain',
        'skill_area',
        'skill_item',
        'service',
        'accommodation',
        'tool',
        'session_form',
        'checklist',
      ]),
    );
  });

  it('filters a list by the review mark', async () => {
    const page = await openCatalog(
      '/catalog/medical-diagnoses',
      [
        {
          path: 'catalog/medical-diagnoses',
          children: definitionRoutes(configs.MEDICAL_DIAGNOSES),
        },
      ],
      READER,
    );
    const url = '/api/v1/catalog/medical-diagnoses';
    (await page.requestTo(url)).flush({ items: [], totalCount: 0 });
    page.harness.detectChanges();
    [...page.el.querySelectorAll<HTMLElement>('.filter')]
      .find((f) => f.textContent!.includes('definitions.review.label'))!
      .querySelector<HTMLElement>('.mat-mdc-select-trigger')!
      .click();
    page.harness.detectChanges();
    const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
    expect(options.map((o) => o.textContent!.trim())).toEqual([
      'definitions.review.all',
      'definitions.review.notReviewed',
      'definitions.review.done',
    ]);
    options[1].click();
    page.harness.detectChanges();
    const request = await page.requestTo(url);
    expect(request.request.params.get('review')).toBe('needed');
  });

  it('names the links, the parent and the attributes of a change in the history', async () => {
    const page = await openCatalog(
      '/catalog/medical-diagnoses/d1',
      [
        {
          path: 'catalog/medical-diagnoses',
          children: definitionRoutes(configs.MEDICAL_DIAGNOSES),
        },
      ],
      [...MAINTAINER, HISTORY],
    );
    const { http, harness, el } = page;
    const url = '/api/v1/catalog/medical-diagnoses/d1';
    http.expectOne(url).flush(detailsOf('d1', 'medical_diagnosis'));
    http.expectOne(`${url}/usage`).flush([]);
    harness.detectChanges();
    await harness.fixture.whenStable();
    [...el.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const change = (id: string, oldValues: object, newValues: object) => ({
      id,
      timestamp: '2026-12-25T10:00:00Z',
      action: 'Update',
      entityName: 'ReferenceDefinition',
      entityId: 'd1',
      module: 'catalog',
      userId: 'u1',
      userEmail: 'layla@example.test',
      oldValues,
      newValues,
      changedColumns: Object.keys(newValues),
    });
    http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush({
        items: [
          change(
            'r1',
            { Links: '{"requiredSpecializations": ["s1"]}' },
            { Links: '{"requiredSpecializations":["s1","s2"]}' },
          ),
          change('r2', { ParentId: 'c1' }, { ParentId: 'c2' }),
          change(
            'r3',
            { Attributes: '{"icd10": "F84.0", "usesSeverity": false}' },
            { Attributes: '{"usesSeverity":true,"icd10":"F84.0"}' },
          ),
          change(
            'r4',
            { Attributes: '{"subtypes": [{"code": "A", "nameAr": "أ", "nameEn": "a"}]}' },
            {
              Attributes:
                '{"subtypes":[{"nameEn":"a","code":"A","nameAr":"أ"},{"nameEn":"b","code":"B","nameAr":"ب"}]}',
            },
          ),
        ],
        page: 1,
        pageSize: 10,
        totalCount: 4,
      });
    http
      .expectOne((r) => r.url === '/api/v1/catalog/specializations/lookup')
      .flush([summary('s1', 'specialization'), summary('s2', 'specialization')]);
    http
      .expectOne((r) => r.url === '/api/v1/catalog/medical-categories/lookup')
      .flush([summary('c1', 'medical_category'), summary('c2', 'medical_category')]);
    harness.detectChanges();

    const rows = [...el.querySelectorAll('app-audit-table .changes li')].map((c) =>
      [...c.querySelectorAll('strong, .muted > app-sentence')].map((part) => part.textContent),
    );
    expect(rows).toEqual([
      ['catalog.fields.requiredSpecializations', 's1 ar', 's1 ar وs2 ar'],
      ['catalog.medicalCategories.singular', 'c1 ar', 'c2 ar'],
      ['catalog.fields.usesSeverity', 'definitions.no', 'definitions.yes'],
      ['catalog.fields.subtypes', 'A · أ', 'A · أ وB · ب'],
    ]);
    const last = [...el.querySelectorAll('app-audit-table .changes li')].at(-1)!;
    expect([...last.querySelectorAll('bdi')].map((name) => name.textContent)).toEqual([
      'أ',
      'أ',
      'ب',
    ]);
  });
});

describe('the usage of an entry', () => {
  const url = '/api/v1/catalog/disciplines/d1';

  /** The Usage tab of an entry that is there, while its usage is still being read. */
  async function openUsage() {
    const page = await openCatalog(
      '/catalog/disciplines/d1',
      [{ path: 'catalog/disciplines', children: definitionRoutes(configs.DISCIPLINES) }],
      MAINTAINER,
    );
    page.http.expectOne(url).flush(detailsOf('d1', 'discipline'));
    await page.tick();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes('definitions.tabs.usage'))!
      .click();
    await page.tick();
    await page.tick();
    const usage = () => page.http.expectOne(`${url}/usage`);
    return { ...page, usage };
  }
  const expectUnknown = (el: HTMLElement) => {
    expect(el.textContent).not.toContain('definitions.usage.none');
    expect(el.textContent).not.toContain('definitions.usage.cannotDelete');
    expect(el.textContent).not.toContain('definitions.actions.delete');
  };

  it('is not called none, and offers no delete, before it is read', async () => {
    const page = await openUsage();
    expectUnknown(page.el);
    page.usage().flush([]);
    await page.tick();
    expect(page.el.textContent).toContain('definitions.usage.none');
    expect(page.el.textContent).toContain('definitions.actions.delete');
  });

  it('says that it could not be read, and reads it again', async () => {
    const page = await openUsage();
    page.usage().flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    expectUnknown(page.el);
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http.expectOne(url).flush(detailsOf('d1', 'discipline'));
    page.usage().flush([{ kind: 'catalog.standard_set', count: 1 }]);
    await page.tick();
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    expect(page.el.textContent).toContain('definitions.usage.cannotDelete');
  });
});

describe('who deletes an entry', () => {
  const holds =
    (...permissions: string[]) =>
    (permission: string) =>
      permissions.includes(permission);
  const entry = { code: 'E1', attributes: { discipline: 'd1' } };

  it('is only the Head Supervisor in the lists administrators maintain', () => {
    const older = Object.values(configs).filter(
      (c): c is DefinitionScreenConfig => 'permissions' in c && c.permissions.manage !== MANAGE,
    );
    expect(older.length).toBeGreaterThan(0);
    for (const config of older) {
      expect(mayDelete(config, entry, holds(config.permissions.manage))).toBe(false);
      expect(mayDelete(config, entry, holds(MANAGE))).toBe(true);
    }
  });

  it('is nobody for the shared default form, the standard template and the rating meanings', () => {
    const all = () => true;
    expect(mayDelete(configs.SESSION_FORMS, entry, all)).toBe(true);
    expect(mayDelete(configs.SESSION_FORMS, { code: 'DEFAULT', attributes: {} }, all)).toBe(false);
    expect(mayDelete(configs.IEP_TEMPLATES, { code: 'STANDARD' }, all)).toBe(false);
    expect(mayDelete(configs.RATING_MEANINGS, entry, all)).toBe(false);
  });
});

describe('the focus in the list of entries', () => {
  it('comes back to the menu after "Cancel", and goes to the next row or the title after "Delete"', async () => {
    const { route, key, config } = KINDS.find((k) => k.config === configs.DISCIPLINES)!;
    const page = await openCatalog(
      route,
      [{ path: route.slice(1), children: definitionRoutes(config) }],
      MAINTAINER,
    );
    const show = async (...ids: string[]) => {
      (await page.requestTo(`/api/v1${route}`)).flush({
        items: ids.map((id) => listItem(id, key)),
        page: 1,
        pageSize: 20,
        totalCount: ids.length,
      });
      page.harness.detectChanges();
      await page.harness.fixture.whenStable();
    };
    const ask = (id: string) => {
      const menu = page.el.querySelector<HTMLElement>(
        `button[aria-label="common.actions ${id.toUpperCase()}"]`,
      )!;
      menu.focus();
      menu.click();
      page.harness.detectChanges();
      [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')]
        .find((i) => i.textContent.includes('definitions.actions.delete'))!
        .click();
    };
    const remove = async (id: string) => {
      ask(id);
      await page.accept();
      page.http.expectOne({ method: 'DELETE', url: `/api/v1${route}/${id}` }).flush(null);
    };
    await show('e1', 'e2');
    ask('e1');
    page.harness.detectChanges();
    const question = () => document.querySelector('mat-dialog-container');
    // It takes the focus once it is open.
    await vi.waitFor(() => expect(question()!.contains(document.activeElement)).toBe(true));
    [...document.querySelectorAll<HTMLElement>('mat-dialog-actions button')]
      .find((b) => b.textContent.includes('common.cancel'))!
      .click();
    await vi.waitFor(() => expect(question()).toBeNull());
    expectFocusOn('common.actions E1');
    await remove('e1');
    await show('e2');
    expectFocusOn('common.actions E2');
    await remove('e2');
    await show();
    expect(expectFocusOn('catalog.disciplines.title').tagName).toBe('H1');
  });
});
