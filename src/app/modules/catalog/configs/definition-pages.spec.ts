import { BreakpointObserver } from '@angular/cdk/layout';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { EffectiveSettingsService } from '@core';
import { definitionRoutes } from '@shared';
import { of } from 'rxjs';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import {
  CHECKLISTS,
  DOMAINS,
  EVALUATION_SCALES,
  GOALS,
  MEDICAL_DIAGNOSES,
  OBJECTIVES,
  SERVICES,
  SESSION_FORMS,
  SKILLS,
  SKILL_ITEMS,
} from './catalog-configs';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';

@Component({ selector: 'app-elsewhere', template: 'elsewhere' })
class Elsewhere {}

const API = '/api/v1/catalog';
const DEVELOPMENT = 'catalog.development.manage';
const ALWAYS_ACTIVE = { ...GOALS, alwaysActive: (entry: { code: string }) => entry.code === 'G1' };
const ROUTES = [
  { path: 'catalog/domains', children: definitionRoutes(DOMAINS) },
  { path: 'catalog/goals', children: definitionRoutes(ALWAYS_ACTIVE) },
  { path: 'catalog/services', children: definitionRoutes(SERVICES) },
  { path: 'catalog/skill-items', children: definitionRoutes(SKILL_ITEMS) },
];
const open = (url: string, permissions = MAINTAINER) => openCatalog(url, ROUTES, permissions);
const at = () => TestBed.inject(Router).url;
const dialog = () => document.querySelector('mat-dialog-container');

describe('the page of a definition', () => {
  it('shows that it is loading, then that it could not be loaded, and tries again', async () => {
    const page = await open('/catalog/goals/g1');
    expect(page.el.querySelector('app-skeleton')).not.toBeNull();
    page.http.expectOne(`${API}/goals/g1`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    expect(page.el.querySelector('app-skeleton')).toBeNull();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http.expectOne(`${API}/goals/g1`).flush(detailsOf('g1', 'goal'));
    await page.tick();
    expect(page.el.querySelector('h1')!.textContent).toContain('g1 ar');
  });

  it.each([
    ['g1', false],
    ['g2', true],
  ])('offers to deactivate %s: %s, as its list does', async (id, offered) => {
    const page = await open(`/catalog/goals/${id}`);
    page.http.expectOne(`${API}/goals/${id}`).flush(detailsOf(id, 'goal'));
    await page.tick();
    expect(page.el.querySelector('.toggle') !== null).toBe(offered);
  });

  describe('on a phone', () => {
    const REVIEWS = 'catalog.review';
    /** With an action of its own, and with somebody else for the reviews. */
    const config = {
      ...{ ...GOALS, moreActions: CHECKLISTS.moreActions },
      permissions: { ...GOALS.permissions, review: REVIEWS },
    };
    /** What leads to a page has its address behind it. */
    const actionsOf = (elements: Iterable<Element>) =>
      [...elements].map((e) =>
        [e.textContent!.trim(), e.getAttribute('href')].filter(Boolean).join(' '),
      );

    async function openOnAPhone(permissions: string[]) {
      TestBed.overrideProvider(BreakpointObserver, {
        useValue: { observe: () => of({ matches: true }) },
      });
      const routes = [{ path: 'catalog/goals', children: definitionRoutes(config) }];
      const page = await openCatalog('/catalog/goals/g1', routes, permissions);
      page.http.expectOne(`${API}/goals/g1`).flush(detailsOf('g1', 'goal'));
      await page.tick();
      return {
        inBar: () =>
          actionsOf(page.el.querySelectorAll('app-page-header [actions] :is(a, button)')),
        inMore: async () => {
          page.el.querySelector<HTMLElement>('[aria-haspopup=menu]')!.click();
          await page.tick();
          return actionsOf(document.querySelectorAll('[mat-menu-item]'));
        },
      };
    }

    it('keeps "Edit" in the title bar, and has the others in the menu "More"', async () => {
      const { inBar, inMore } = await openOnAPhone([...MAINTAINER, REVIEWS]);
      expect(inBar()).toEqual(['definitions.actions.edit /catalog/goals/g1/edit', 'common.more']);
      expect(await inMore()).toEqual([
        'definitions.actions.review',
        'catalog.checklists.load.versionAction /catalog/goals/g1/load',
        'definitions.actions.deactivate',
      ]);
    });

    it('needs no menu for who may only review', async () => {
      const { inBar } = await openOnAPhone([...READER, REVIEWS]);
      expect(inBar()).toEqual(['definitions.actions.review']);
    });
  });

  it.each([
    [
      'only what is under them in the special education catalog',
      MAINTAINER,
      [true, true, false, false],
    ],
    [
      'everything to who also manages development',
      [...MAINTAINER, DEVELOPMENT],
      [true, true, true, true],
    ],
    [
      'nothing to who manages development only',
      [...READER, DEVELOPMENT],
      [false, false, true, true],
    ],
  ])('lets a domain grow by the permission of each kind: %s', async (_, permissions, expected) => {
    const page = await open('/catalog/domains/d1', permissions);
    page.http.expectOne(`${API}/domains/d1`).flush(detailsOf('d1', 'domain'));
    await page.tick();
    page.http
      .match((r) => r.params.get('parentId') === 'd1')
      .forEach((r) => r.flush([summary('a', 'x'), summary('b', 'x')]));
    await page.tick();
    const found: boolean[] = [];
    for (const label of ['skillAreas', 'goals', 'skillCategories', 'developmentalLevels']) {
      [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
        .find((t) => t.textContent!.includes(`catalog.${label}.title`))!
        .click();
      await page.tick();
      await page.tick();
      const actions = page.el.querySelector('.child-actions')!;
      const add = actions.querySelector('a') !== null;
      found.push(add);
      const ordered = label === 'skillCategories' || label === 'developmentalLevels';
      expect(actions.querySelector('button') !== null).toBe(add && ordered);
    }
    expect(found).toEqual(expected);
  });
});

describe('the form of a definition', () => {
  async function edit() {
    const page = await open('/catalog/services/s1/edit');
    const flush = async (nameEn: string, version: number) => {
      page.http.expectOne(`${API}/services/s1`).flush(
        detailsOf('s1', 'service', {
          nameEn,
          version,
          attributes: { mode: 'Individual', sessionMinutes: 30, sessionsPerWeek: 2 },
        }),
      );
      await page.tick();
    };
    await flush('Speech', 7);
    return { ...page, flush };
  }
  const leave = async (page: Awaited<ReturnType<typeof edit>>) => {
    page.el.querySelector<HTMLElement>('.form-actions a')!.click();
    await page.tick();
  };

  it('asks before what was typed is lost, and only then', async () => {
    const page = await edit();
    page.type('nameEn', 'Mine');
    await leave(page);
    expect(dialog()!.textContent).toContain('common.unsavedTitle');
    expect(at()).toBe('/catalog/services/s1/edit');
  });

  it('asks nothing when nothing was typed', async () => {
    const page = await edit();
    await leave(page);
    expect(dialog()).toBeNull();
    await vi.waitFor(() => expect(at()).toBe('/catalog/services/s1'), { timeout: 4000 });
  });

  // Their fields of more than one value write to the form themselves.
  it.each([EVALUATION_SCALES, MEDICAL_DIAGNOSES, OBJECTIVES, SESSION_FORMS, SKILLS])(
    'asks nothing when nothing was typed: $i18n',
    async (config) => {
      const routes = [
        { path: 'catalog/kind', children: definitionRoutes(config) },
        { path: '**', component: Elsewhere },
      ];
      const page = await openCatalog('/catalog/kind/x1/edit', routes, [
        ...[...MAINTAINER, DEVELOPMENT, ...Object.values(config.permissions)],
      ]);
      const attributes = {
        levels: [
          { value: 0, code: 'NO', nameAr: 'لا', nameEn: 'No', meetsMastery: false },
          { value: 1, code: 'YES', nameAr: 'نعم', nameEn: 'Yes', meetsMastery: true },
        ],
      };
      page.http
        .expectOne((r) => r.url.endsWith('/x1'))
        .flush(detailsOf('x1', 'kind', { attributes }));
      await page.tick();
      expect(page.el.querySelector('form')).not.toBeNull();
      void TestBed.inject(Router).navigateByUrl('/elsewhere');
      await page.tick();
      expect(dialog()).toBeNull();
      await vi.waitFor(() => expect(at()).toBe('/elsewhere'));
    },
  );

  it('asks nothing once it is saved', async () => {
    const page = await edit();
    page.type('nameEn', 'Mine');
    page.submit();
    page.http
      .expectOne({ method: 'PUT', url: `${API}/services/s1` })
      .flush(detailsOf('s1', 'service'));
    await page.tick();
    expect(dialog()).toBeNull();
    await vi.waitFor(() => expect(at()).toBe('/catalog/services/s1'), { timeout: 4000 });
  });

  it('is sent once, and "Save" keeps the focus when it is refused', async () => {
    const page = await edit();
    page.type('nameEn', 'Mine');
    const save = page.el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    save.focus();
    save.click();
    page.harness.detectChanges();
    expectFocusWaitsOn('common.save');
    save.click();
    page.http
      .expectOne({ method: 'PUT', url: `${API}/services/s1` })
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    expect(canBePressed(expectFocusOn('common.save'))).toBe(true);
  });

  it('keeps what was typed when someone else saved first, and reads theirs on request', async () => {
    const page = await edit();
    const name = () => page.el.querySelector<HTMLInputElement>('#nameEn')!.value;
    page.type('nameEn', 'Mine');
    page.submit();
    page.http
      .expectOne({ method: 'PUT', url: `${API}/services/s1` })
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await page.tick();
    page.http.expectNone(`${API}/services/s1`);
    expect(name()).toBe('Mine');
    expect(page.el.querySelector('[role="alert"]')!.textContent).toContain(
      'definitions.form.conflict',
    );
    page.el.querySelector<HTMLElement>('.reload')!.click();
    await page.flush('Theirs', 8);
    expect(name()).toBe('Theirs');
    expect(page.el.querySelector('[role="alert"]')).toBeNull();
  });

  it.each(['ageFromMonths', 'ageToMonths'])('takes whole months only: %s', async (key) => {
    const page = await open('/catalog/skill-items/new');
    page.type(`attr-${key}`, '12.5');
    page.submit();
    const field = page.el.querySelector(`#attr-${key}`)!.closest('app-form-field')!;
    expect(field.querySelector('.error')!.textContent).toBe('validation.integer');
    page.type(`attr-${key}`, '12');
    expect(field.querySelector('.error')).toBeNull();
  });
});

describe('the list of definitions', () => {
  async function list(segment: string, type: string) {
    const page = await open(`/catalog/${segment}`);
    const request = await page.requestTo(`${API}/${segment}`);
    request.flush({ items: [listItem('x1', type)], page: 1, pageSize: 20, totalCount: 1 });
    await page.tick();
    const headers = () =>
      [...page.el.querySelectorAll<HTMLElement>('th')].map((h) => h.textContent!.trim());
    return { ...page, headers };
  }

  it('has a label over every filter, the first one too', async () => {
    const { el } = await list('skill-items', 'skill_item');
    const labels = [...el.querySelectorAll('.toolbar .filter')].map(
      (f) => f.querySelector('.filter-label')?.textContent?.trim() ?? null,
    );
    expect(labels[0]).toBe('catalog.skillAreas.singular');
    expect(labels).not.toContain(null);
    expect(el.querySelectorAll('.toolbar app-definition-picker')).toHaveLength(2);
  });

  it('keeps room for the names of the services beside short headers', async () => {
    const { el, headers } = await list('services', 'service');
    expect(headers()).toContain('catalog.services.minutesColumn');
    expect(headers()).toContain('catalog.services.perWeekColumn');
    const name = [...el.querySelectorAll<HTMLElement>('th')].find((h) =>
      h.textContent!.includes('definitions.fields.name'),
    )!;
    expect(name.style.minInlineSize).toBe('14rem');
  });

  it('shows no review badge where the organization turned them off', async () => {
    const page = await list('goals', 'goal');
    expect(page.headers()).toContain('definitions.review.label');
    expect(page.el.querySelector('tbody')!.textContent).toContain('definitions.review.notReviewed');
    TestBed.inject(EffectiveSettingsService).reload();
    page.http
      .match('/api/v1/configuration/settings/effective')
      .forEach((r) => r.flush({ 'catalog.showReviewBadges': false }));
    await page.tick();
    expect(page.headers()).not.toContain('definitions.review.label');
    expect(page.el.querySelector('tbody')!.textContent).not.toContain('definitions.review');
  });
});
