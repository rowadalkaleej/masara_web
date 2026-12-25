import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { EffectiveSettingsService } from '@core';
import { DefinitionSummary, definitionRoutes } from '@shared';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import { DOMAINS, GOALS, OBJECTIVES, SKILL_ITEMS } from './catalog-configs';

const API = '/api/v1/catalog';
const ROUTES = [
  { path: 'catalog/goals', children: definitionRoutes(GOALS) },
  { path: 'catalog/objectives', children: definitionRoutes(OBJECTIVES) },
  { path: 'catalog/skill-items', children: definitionRoutes(SKILL_ITEMS) },
];
const academic: DefinitionSummary = { ...summary('d1', 'domain'), code: 'ACD' };
const motor: DefinitionSummary = { ...summary('d2', 'domain'), code: 'MOT' };

const wording = {
  condition: { ar: 'أمام زملائه', en: 'In front of classmates' },
  criterion: { ar: 'في 4 من 5 محاولات', en: 'In 4 of 5 trials' },
};
const rated = { ...wording, measurementType: 'Rating', target: 10 };

const open = (url: string, permissions: string[]) => openCatalog(url, ROUTES, permissions);
type Page = Awaited<ReturnType<typeof open>>;

const errorsIn = (page: Page) =>
  [...page.el.querySelectorAll('.error')].map((e) => e.textContent!.trim());

/** Answers the lookups that name chosen entries. */
async function nameChosen(page: Page, ...known: DefinitionSummary[]) {
  for (const request of page.http.match(
    (r) => r.url.endsWith('/lookup') && !!r.params.get('ids'),
  )) {
    const ids = request.request.params.get('ids')!.split(',');
    request.flush(known.filter((k) => ids.includes(k.id)));
  }
  page.harness.detectChanges();
  await page.harness.fixture.whenStable();
  page.harness.detectChanges();
}

async function choose(page: Page, id: string, option: string) {
  page.el.querySelector<HTMLElement>(`[id="${id}"] .mat-mdc-select-trigger`)!.click();
  page.harness.detectChanges();
  [...document.querySelectorAll<HTMLElement>('mat-option')]
    .find((o) => o.textContent!.includes(option))!
    .click();
  page.harness.detectChanges();
  await page.harness.fixture.whenStable();
  page.harness.detectChanges();
}

describe('goal screens', () => {
  async function edit(domain: DefinitionSummary, attributes = {}) {
    const page = await open('/catalog/goals/g1/edit', MAINTAINER);
    page.http
      .expectOne(`${API}/goals/g1`)
      .flush(detailsOf('g1', 'goal', { parentId: domain.id, attributes }));
    page.harness.detectChanges();
    await nameChosen(page, domain, summary('s1', 'subject'));
    const put = () =>
      page.http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/goals/g1`).request.body;
    return { ...page, put };
  }

  it('asks for a subject when the domain is Academic', async () => {
    const page = await edit(academic);
    expect(page.el.querySelector('[id="attr-subject"]')).not.toBeNull();
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.http.expectNone((r) => r.method === 'PUT');
  });

  it('saves the subject of an Academic goal', async () => {
    const page = await edit(academic, { subject: 's1' });
    page.submit();
    expect(page.put()).toMatchObject({ parentId: 'd1', attributes: { subject: 's1' } });
  });

  it('has no subject in another domain, not even one it had before', async () => {
    const page = await edit(motor, { subject: 's1' });
    expect(page.el.querySelector('[id="attr-subject"]')).toBeNull();
    page.submit();
    expect(page.put()).toMatchObject({ parentId: 'd2', attributes: {} });
  });

  it('shows the skill area it came with from a checklist, and sends it back', async () => {
    const page = await edit(motor, { skillArea: 'a1' });
    const picker = page.harness.fixture.debugElement
      .queryAll(By.css('app-definition-picker'))
      .find((p) => p.componentInstance.type() === 'catalog.skill_area')!.componentInstance;
    // Only the areas of the goal's own domain fit.
    expect(picker.parentId()).toBe('d2');
    page.submit();
    expect(page.put().attributes).toEqual({ skillArea: 'a1' });
  });

  it('starts a goal under the domain it was opened from', async () => {
    const page = await open('/catalog/goals/new?parentId=d1', MAINTAINER);
    await nameChosen(page, academic);
    expect(page.el.querySelector('[id="attr-subject"]')).not.toBeNull();
  });

  it('is listed on its domain, and lists its objectives', () => {
    expect(DOMAINS.children!.map((c) => c.type)).toContain('catalog.goal');
    expect(GOALS.children!.map((c) => c.type)).toEqual(['catalog.objective']);
    expect(OBJECTIVES.parent!.types).toEqual(['catalog.goal']);
  });
});

describe('objective screens', () => {
  async function create() {
    const page = await open('/catalog/objectives/new?parentId=g1', MAINTAINER);
    await nameChosen(page, summary('g1', 'goal'));
    page.type('code', 'OBJ-1');
    page.type('nameAr', 'يحكي قصة');
    page.type('nameEn', 'Tells a story');
    const pair = (key: string, ar: string, en: string) => {
      const fields = page.el
        .querySelector(`[id="attr-${key}"]`)!
        .closest('.pair')!
        .querySelectorAll('textarea');
      [ar, en].forEach((text, i) => {
        fields[i].value = text;
        fields[i].dispatchEvent(new Event('input'));
      });
      page.harness.detectChanges();
    };
    const link = (ids: string[]) => {
      page.harness.fixture.debugElement
        .queryAll(By.css('app-definition-picker'))
        .find((p) => p.componentInstance.type() === 'catalog.skill_item')!
        .componentInstance.onChange(ids);
      page.harness.detectChanges();
    };
    const post = () =>
      page.http.expectOne((r) => r.method === 'POST' && r.url === `${API}/objectives`);
    return { ...page, pair, link, post };
  }

  async function edit(attributes: Record<string, unknown>) {
    const page = await open('/catalog/objectives/o1/edit', MAINTAINER);
    const item = summary('i1', 'skill_item');
    page.http
      .expectOne(`${API}/objectives/o1`)
      .flush(
        detailsOf('o1', 'objective', { parentId: 'g1', attributes, links: { skillItems: [item] } }),
      );
    page.harness.detectChanges();
    await nameChosen(page, summary('g1', 'goal'), item);
    const put = () =>
      page.http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/objectives/o1`);
    return { ...page, put, attributes: () => put().request.body.attributes };
  }

  it('saves the wording in three parts, rated 0 to 10 with target 10 and no mastery rule', async () => {
    const page = await create();
    expect(page.el.textContent).toContain('catalog.fields.performanceAr');
    page.pair('condition', wording.condition.ar, wording.condition.en);
    page.pair('criterion', wording.criterion.ar, wording.criterion.en);
    page.link(['i1', 'i2']);
    page.submit();
    expect(page.post().request.body).toMatchObject({
      code: 'OBJ-1',
      nameAr: 'يحكي قصة',
      nameEn: 'Tells a story',
      parentId: 'g1',
      attributes: rated,
      links: { skillItems: ['i1', 'i2'], ageRanges: [] },
    });
  });

  it('asks for the condition and the criterion in both languages, and for a skill item', async () => {
    const page = await create();
    page.pair('condition', wording.condition.ar, '');
    page.pair('criterion', '', wording.criterion.en);
    page.submit();
    expect(errorsIn(page)).toEqual([
      'validation.both_languages',
      'validation.both_languages',
      'validation.required',
    ]);
    page.http.expectNone((r) => r.method === 'POST');
  });

  it('offers no link to a diagnosis, a category or a specialization', () => {
    const targets = OBJECTIVES.fields.map((f) => f.targetType).filter((t) => !!t);
    expect(targets.sort()).toEqual([
      'catalog.age_range',
      'catalog.skill_item',
      'catalog.teaching_strategy',
    ]);
  });

  it('leaves the target to the skill item once a rating becomes a quantity', async () => {
    const page = await edit(rated);
    await choose(page, 'attr-measurementType', 'measurementTypes.Quantity');
    expect(page.el.textContent).toContain('catalog.objectives.targetHints.Quantity');
    page.submit();
    expect(page.attributes()).toEqual({ ...wording, measurementType: 'Quantity' });
  });

  it('says so when no linked skill item has a target to use', async () => {
    const page = await edit({ ...wording, measurementType: 'Quantity' });
    page.submit();
    page.put().flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'attributes.target', code: 'validation.required' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    page.harness.detectChanges();
    expect(errorsIn(page)).toEqual(['validation.required']);

    page.type('attr-target', '12.5');
    page.submit();
    expect(page.attributes()).toMatchObject({ target: 12.5 });
  });

  it('asks for the target of a percent, and takes 10 again for a rating', async () => {
    const page = await edit(rated);
    await choose(page, 'attr-measurementType', 'measurementTypes.PercentCorrect');
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);

    await choose(page, 'attr-measurementType', 'measurementTypes.Rating');
    page.submit();
    expect(page.attributes()).toEqual(rated);
  });

  it('keeps the target it was saved with', async () => {
    const saved = { ...wording, measurementType: 'PercentCorrect', target: 80 };
    const page = await edit(saved);
    page.submit();
    expect(page.attributes()).toEqual(saved);
  });

  it.each([
    ['Rating', '11'],
    ['Rating', '7.5'],
    ['Rating', '0'],
    ['PercentCorrect', '101'],
    ['PercentCorrect', '0'],
    ['Quantity', '-1'],
  ])('refuses a target of a %s of %s', async (measurementType, target) => {
    const page = await edit({ ...wording, measurementType, target: 5 });
    page.type('attr-target', target);
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.out_of_range']);
    page.http.expectNone((r) => r.method === 'PUT');
  });

  it('sets a mastery rule', async () => {
    const page = await edit(rated);
    page.type('attr-masteryRule', '4');
    await choose(page, 'attr-masteryRule-consecutive', 'masteryRule.any');
    page.submit();
    expect(page.attributes()).toEqual({
      ...rated,
      masteryRule: { sessions: 4, consecutive: false },
    });
  });

  it('removes the mastery rule when its sessions are cleared', async () => {
    const page = await edit({ ...rated, masteryRule: { sessions: 3, consecutive: true } });
    page.type('attr-masteryRule', '');
    page.submit();
    expect(page.attributes()).toEqual(rated);
  });

  it('shows and keeps the percent a mastery rule carries', async () => {
    const saved = { ...rated, masteryRule: { percent: 80, sessions: 3, consecutive: true } };
    const page = await edit(saved);
    expect(page.el.querySelector<HTMLInputElement>('[id="attr-masteryRule-percent"]')!.value).toBe(
      '80',
    );
    page.type('attr-masteryRule', '4');
    page.submit();
    expect(page.attributes()).toEqual({
      ...rated,
      masteryRule: { percent: 80, sessions: 4, consecutive: true },
    });
  });

  it('asks for no percent where the rule carries none', async () => {
    const page = await edit({ ...rated, masteryRule: { sessions: 3, consecutive: true } });
    expect(page.el.querySelector('[id="attr-masteryRule-percent"]')).toBeNull();
  });

  it('refuses a mastery rule of no sessions', async () => {
    const page = await edit({ ...rated, masteryRule: { sessions: 3, consecutive: true } });
    page.type('attr-masteryRule', '0');
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.out_of_range']);
  });

  it('keeps the suggested strategy and family activity', async () => {
    const saved = {
      ...rated,
      suggestedStrategy: 't1',
      suggestedFamilyActivity: { ar: 'اقرأ معه قصة' },
      masteryRule: { sessions: 3, consecutive: true },
    };
    const page = await edit(saved);
    page.submit();
    expect(page.attributes()).toEqual(saved);
  });

  it('keeps a description it has, without asking for one', async () => {
    const page = await open('/catalog/objectives/o1/edit', MAINTAINER);
    page.http.expectOne(`${API}/objectives/o1`).flush(
      detailsOf('o1', 'objective', {
        parentId: 'g1',
        attributes: rated,
        links: { skillItems: [summary('i1', 'skill_item')] },
        descriptionAr: 'وصف',
      }),
    );
    page.harness.detectChanges();
    expect(page.el.querySelector('#descriptionAr')).toBeNull();
    page.submit();
    expect(
      page.http.expectOne((r) => r.method === 'PUT').request.body as { descriptionAr: string },
    ).toMatchObject({ descriptionAr: 'وصف' });
  });

  it('lists objectives under their wording, with the goal, the measurement and the badge', async () => {
    const page = await open('/catalog/objectives', READER);
    await page.settle();
    page.http
      .expectOne((r) => r.url === `${API}/objectives`)
      .flush({
        items: [listItem('o1', 'objective', { parentId: 'g1', attributes: rated })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
    page.harness.detectChanges();
    await nameChosen(page, summary('g1', 'goal'));
    expect(page.el.querySelector('thead')!.textContent).toContain('catalog.fields.performance');
    const row = page.el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('g1 en');
    expect(row).toContain('catalog.values.measurementTypes.Rating');
    expect(row).toContain('definitions.review.notReviewed');
    expect(page.el.querySelector('a[href="/catalog/objectives/new"]')).toBeNull();
  });

  it('shows both languages of the wording, and what applies where nothing is set', async () => {
    const page = await open('/catalog/objectives/o1', READER);
    page.http.expectOne(`${API}/objectives/o1`).flush(
      detailsOf('o1', 'objective', {
        attributes: { ...wording, measurementType: 'Quantity' },
        links: { skillItems: [summary('i1', 'skill_item'), summary('i2', 'skill_item')] },
      }),
    );
    page.http.expectOne(`${API}/objectives/o1/usage`).flush([]);
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    const text = page.el.querySelector('dl.fields')!.textContent!;
    for (const part of [wording.condition, wording.criterion]) {
      expect(text).toContain(part.ar);
      expect(text).toContain(part.en);
    }
    expect(text).toContain('catalog.objectives.ownTarget');
    expect(text).toContain('catalog.objectives.templateRule');
    expect(page.el.querySelectorAll('dl.fields a.chip')).toHaveLength(2);
  });

  it('tells its history in words', async () => {
    const page = await open('/catalog/objectives/o1', [...READER, 'audit.view']);
    page.http.expectOne(`${API}/objectives/o1`).flush(detailsOf('o1', 'objective'));
    page.http.expectOne(`${API}/objectives/o1/usage`).flush([]);
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!.click();
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    page.http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush({
        items: [
          {
            id: 'r1',
            timestamp: '2026-12-25T10:00:00Z',
            action: 'Update',
            entityName: 'ReferenceDefinition',
            entityId: 'o1',
            module: 'catalog',
            userId: 'u1',
            userEmail: 'layla@example.test',
            oldValues: { NameAr: 'يحكي', Attributes: '{"target":10}' },
            newValues: {
              NameAr: 'يروي',
              Attributes: '{"target":8,"masteryRule":{"sessions":4,"consecutive":true}}',
            },
            changedColumns: ['NameAr', 'Attributes'],
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
      });
    page.harness.detectChanges();
    const rows = [...page.el.querySelectorAll('app-audit-table .changes li')].map((c) =>
      [...c.querySelectorAll('strong, bdi')].map((part) => part.textContent),
    );
    expect(rows).toEqual([
      ['catalog.fields.performanceAr', 'يحكي', 'يروي'],
      ['catalog.fields.target', '10', '8'],
      ['catalog.fields.masteryRule', '—', 'catalog.objectives.masteryRule.text'],
    ]);
  });

  it.each(['goals', 'objectives'])('keeps the %s form from a reader', async (segment) => {
    const { el } = await open(`/catalog/${segment}/new`, READER);
    expect(el.textContent).toContain('forbidden');
  });
});

describe('the objectives of a skill item', () => {
  const objective = {
    id: 'o1',
    code: 'OBJ-1',
    goal: {
      id: 'g1',
      code: 'G1',
      nameAr: 'أن يعبّر عن أفكاره',
      nameEn: 'Expresses ideas',
      domain: { id: 'd1', code: 'EL', nameAr: 'اللغة', nameEn: 'Language' },
      subjectId: null,
    },
    performance: { ar: 'يحكي قصة', en: 'Tells a story' },
    ...wording,
    measurementType: 'PercentCorrect',
    target: 80,
    masteryRule: { sessions: 3, consecutive: true },
    suggestedStrategy: { id: 't1', code: 'T1', nameAr: 'النمذجة', nameEn: 'Modelling' },
    suggestedFamilyActivity: { ar: 'اقرأ معه قصة' },
    isReviewed: false,
    ageRanges: [] as object[],
  };
  const range = { code: 'R', startMonths: 0, endMonths: 36, isActive: true };

  async function openTab() {
    const page = await open('/catalog/skill-items/i1', READER);
    page.http.expectOne(`${API}/skill-items/i1`).flush(detailsOf('i1', 'skill_item'));
    page.http.expectOne(`${API}/skill-items/i1/usage`).flush([]);
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes('catalog.objectives.title'))!
      .click();
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
    const answer = async (body: object | null, status = 200) => {
      page.http
        .expectOne(`${API}/skill-items/i1/objectives`)
        .flush(body, { status, statusText: `${status}` });
      page.harness.detectChanges();
    };
    return { ...page, answer };
  }

  it('shows each with its goal, wording, defaults and suggestions to a reader', async () => {
    const page = await openTab();
    await page.answer([objective]);
    const text = page.el.querySelector('app-skill-item-objectives')!.textContent!;
    for (const shown of [
      'يحكي قصة',
      'أن يعبّر عن أفكاره',
      wording.condition.ar,
      wording.criterion.ar,
      'catalog.values.measurementTypes.PercentCorrect',
      '80%',
      'catalog.objectives.masteryRule.text',
      'النمذجة',
      'اقرأ معه قصة',
      'definitions.review.notReviewed',
    ]) {
      expect(text).toContain(shown);
    }
    expect(page.el.querySelector('a[href="/catalog/objectives/o1"]')).not.toBeNull();
    expect(page.el.querySelector('a[href="/catalog/goals/g1"]')).not.toBeNull();
  });

  it('shows no review badge where the organization turned them off', async () => {
    const page = await openTab();
    TestBed.inject(EffectiveSettingsService).reload();
    page.http
      .match('/api/v1/configuration/settings/effective')
      .forEach((r) => r.flush({ 'catalog.showReviewBadges': false }));
    await page.answer([objective]);
    const text = page.el.querySelector('app-skill-item-objectives')!.textContent!;
    expect(text).toContain('يحكي قصة');
    expect(text).not.toContain('definitions.review');
  });

  it('names the Age ranges of each, or says that it fits all ages', async () => {
    const page = await openTab();
    await page.answer([
      {
        ...objective,
        ageRanges: [
          { ...range, id: 'r1', nameAr: 'المبكرة', nameEn: 'Early' },
          { ...range, id: 'r2', nameAr: 'القديمة', nameEn: 'Old', isActive: false },
        ],
      },
      { ...objective, id: 'o2' },
    ]);
    const ages = [...page.el.querySelectorAll('app-skill-item-objectives dl')].map(
      (dl) => dl.querySelector('dd:last-of-type')!.textContent,
    );
    expect(ages).toEqual(['المبكرة والقديمة (status.inactive)', 'catalog.ageRanges.allAges']);
  });

  it('names the percent of a mastery rule that carries one', async () => {
    const page = await openTab();
    await page.answer([
      { ...objective, target: 70, masteryRule: { percent: 85, sessions: 3, consecutive: true } },
    ]);
    expect(page.el.querySelector('app-skill-item-objectives')!.textContent).toContain(
      'catalog.objectives.masteryRule.percentText',
    );
  });

  it('says that none is linked, instead of offering one', async () => {
    const page = await openTab();
    await page.answer([]);
    expect(page.el.textContent).toContain('catalog.objectives.noneLinked');
  });

  it('says that they could not be loaded, and tries again', async () => {
    const page = await openTab();
    await page.answer(null, 503);
    expect(page.el.textContent).not.toContain('catalog.objectives.noneLinked');
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    page.harness.detectChanges();
    await page.answer([objective]);
    expect(page.el.textContent).toContain('يحكي قصة');
  });
});
