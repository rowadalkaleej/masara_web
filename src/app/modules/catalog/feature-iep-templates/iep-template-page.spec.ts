import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { DefinitionDetails, DefinitionScreenConfig, definitionRoutes } from '@shared';
import { IEP_TEMPLATES } from '../configs/catalog-configs';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
import { partsOf } from './template-sentences';

const API = '/api/v1/catalog/iep-templates';
const routesOf = (config: DefinitionScreenConfig) => [
  { path: 'catalog/iep-templates', children: definitionRoutes(config) },
];
const ROUTES = routesOf(IEP_TEMPLATES);

const SETTINGS = {
  length: 'EndOfAcademicYear',
  noticeDays: 14,
  graceDays: 7,
  behaviourPlan: 'Hidden',
  transitionPlan: 'Hidden',
  familyRole: 'Hidden',
  consultation: 'Hidden',
  sessionsWithoutImprovement: 4,
  daysWithoutSession: 21,
  followUpCheckDays: 28,
  masteryRule: { sessions: 3, consecutive: true },
  guardianSees: ['GoalsAndObjectives', 'Services'],
};
const STANDARD = {
  id: 's1',
  code: 'STANDARD',
  nameAr: 'القياسي',
  nameEn: 'Standard',
  isStandard: true,
  isReviewed: true,
  settings: { ...SETTINGS, lengthMonths: null, whenToUse: { ar: 'للجميع' } },
  ageRanges: [],
  defaultOf: [],
};
const early = summary('r1', 'age_range');
/** The answer of a save. */
const savedAs = (attributes: Record<string, unknown>, version = 8) =>
  detailsOf('t1', 'iep_template', { attributes, links: { ageRanges: [early] }, version });
const OFFERED = {
  ...STANDARD,
  id: 't1',
  code: 'T1',
  isStandard: false,
  ageRanges: [
    { ...early, startMonths: 0, endMonths: 36 },
    { ...summary('r2', 'age_range'), startMonths: 36, endMonths: 72 },
  ],
  defaultOf: ['r1'],
};

async function open(
  url: string,
  permissions: string[],
  extra: Partial<DefinitionDetails> = {},
  offered: object[] = [STANDARD, OFFERED],
  config = IEP_TEMPLATES,
) {
  const page = await openCatalog(url, routesOf(config), permissions);
  const flush = async (change = extra) => {
    await page.tick();
    page.http.expectOne(`${API}/offered`).flush(offered);
    page.http.match(`${API}/t1`).forEach((r) =>
      r.flush(
        detailsOf('t1', 'iep_template', {
          attributes: SETTINGS,
          links: { ageRanges: [early] },
          ...change,
        }),
      ),
    );
    await page.tick();
  };
  await flush();
  const value = (key: string) => page.el.querySelector<HTMLElement>(`#value-${key}`)!;
  const tap = async (key: string) => {
    value(key).click();
    await page.tick();
  };
  const button = (text: string) =>
    [...page.el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent!.includes(text),
    );
  const pick = async (text: string) => {
    [...page.el.querySelectorAll<HTMLElement>('.editor mat-radio-button')]
      .find((r) => r.textContent!.includes(text))!
      .querySelector('input')!
      .click();
    await page.tick();
  };
  const put = () => page.http.expectOne({ method: 'PUT', url: `${API}/t1` });
  /** Answers what uses the template, if the page asks. */
  const flushUsage = async (usage: object[] = []) => {
    page.http
      .match(`${API}/t1/usage`)
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush(usage));
    await page.tick();
  };
  return { ...page, flush, flushUsage, value, tap, button, pick, put };
}
/** Reads of the template itself. What uses it is read on its own. */
const readsTemplate = (r: { method: string; url: string }) =>
  r.method === 'GET' && r.url.startsWith(API) && !r.url.endsWith('/usage');

describe('the sentences of a template', () => {
  it('are cut at their values, and lose none the translation leaves out', () => {
    expect(partsOf('From {a} to {b}.', ['a', 'b'])).toEqual([
      { text: 'From ' },
      { text: '', value: 'a' },
      { text: ' to ' },
      { text: '', value: 'b' },
      { text: '.' },
    ]);
    expect(partsOf('Text', ['a'])).toEqual([{ text: 'Text' }, { text: '', value: 'a' }]);
  });
});

describe('the IEP template page', () => {
  it('gives a reader the values in words, and nothing to tap', async () => {
    const page = await open('/catalog/iep-templates/t1', READER, { attributes: SETTINGS });
    const text = page.el.querySelector('form')!.textContent!;
    for (const shown of [
      't1 ar',
      'r1 ar',
      'catalog.values.templateLengths.EndOfAcademicYear',
      '14 يومًا',
      '7 أيام',
      'catalog.values.sectionStates.Hidden',
      '21 يومًا',
    ]) {
      expect(text).toContain(shown);
    }
    expect(page.el.querySelectorAll('.value')).toHaveLength(0);
    expect(page.el.querySelectorAll('form button')).toHaveLength(0);
    expect(page.el.textContent).toContain('catalog.iepTemplates.note');
    expect(page.el.textContent).toContain('definitions.readOnly');
  });

  it('names the Age ranges it is the default of', async () => {
    const page = await open('/catalog/iep-templates/t1', READER);
    const links = [...page.el.querySelectorAll<HTMLElement>('.summary a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/catalog/age-ranges/r1']);
  });

  it('changes a value where it stands, and saves the whole template', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER, { descriptionAr: 'وصف' });
    expect(page.button('common.save')).toBeUndefined();
    await page.tap('familyRole');
    expect(page.value('familyRole').getAttribute('aria-expanded')).toBe('true');
    await page.pick('sectionStates.Required');
    expect(page.value('familyRole').textContent).toContain('sectionStates.Required');
    await page.tap('length');
    expect(page.el.querySelectorAll('.editor')).toHaveLength(1);
    await page.pick('templateLengths.Months');
    page.type('attr-lengthMonths', '6');
    expect(page.value('length').textContent).toContain('6 أشهر');
    page.submit();
    const put = page.put();
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({
      nameAr: 't1 ar',
      nameEn: 't1 en',
      descriptionAr: 'وصف',
      descriptionEn: null,
      attributes: { ...SETTINGS, familyRole: 'Required', length: 'Months', lengthMonths: 6 },
      links: { ageRanges: ['r1'] },
    });
    put.flush(savedAs({ ...SETTINGS, familyRole: 'Required' }));
    await page.tick();
    expect(page.button('common.save')).toBeUndefined();
    expect(page.el.querySelector('.editor')).toBeNull();
    expect(page.value('familyRole').textContent).toContain('sectionStates.Required');
  });

  it('saves again from the answer of the save, without reading the template again', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush(savedAs({ ...SETTINGS, graceDays: 9 }));
    await page.tick();
    page.http.expectNone(readsTemplate);
    await page.tap('graceDays');
    page.type('attr-graceDays', '10');
    page.submit();
    const second = page.put();
    expect(second.request.headers.get('If-Match')).toBe('"8"');
    expect(second.request.body.attributes.graceDays).toBe(10);
  });

  it('keeps what was typed when someone else saved first, and reads theirs on request', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.submit();
    page
      .put()
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await page.tick();
    page.http.expectNone(readsTemplate);
    expect(page.value('graceDays').textContent).toContain('9 أيام');
    expect(page.el.querySelector('form [role="alert"]')!.textContent).toContain(
      'definitions.form.conflict',
    );
    page.el.querySelector<HTMLElement>('.reload')!.click();
    await page.flush({ attributes: { ...SETTINGS, graceDays: 5 }, version: 8 });
    expect(page.value('graceDays').textContent).toContain('5 أيام');
    expect(page.el.querySelector('form [role="alert"]')).toBeNull();
    expect(page.button('common.save')).toBeUndefined();
  });

  it.each(['behaviourPlan', 'transitionPlan', 'consultation'])(
    'sets %s to hidden, shown or required',
    async (key) => {
      const page = await open('/catalog/iep-templates/t1', MAINTAINER);
      let version = 7;
      for (const state of ['Shown', 'Required', 'Hidden']) {
        await page.tap(key);
        expect(page.el.querySelectorAll('.editor mat-radio-button')).toHaveLength(3);
        await page.pick(`sectionStates.${state}`);
        expect(page.value(key).textContent).toContain(`sectionStates.${state}`);
        page.submit();
        const put = page.put();
        expect(put.request.body.attributes).toEqual({ ...SETTINGS, [key]: state });
        put.flush(savedAs({ ...SETTINGS, [key]: state }, ++version));
        await page.tick();
      }
    },
  );

  it('turns a rule off when its number is cleared', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('daysWithoutSession');
    page.type('attr-daysWithoutSession', '');
    expect(page.value('daysWithoutSession').textContent).toContain('catalog.iepTemplates.off');
    page.submit();
    expect(page.put().request.body.attributes).not.toHaveProperty('daysWithoutSession');
  });

  it.each([
    ['noticeDays', '366', 'validation.out_of_range'],
    ['noticeDays', '1.5', 'validation.integer'],
    ['noticeDays', '', 'validation.required'],
    ['followUpCheckDays', '0', 'validation.out_of_range'],
    ['masteryRule', '', 'validation.required'],
  ])('refuses %s of "%s", and opens it', async (key, typed, error) => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap(key);
    page.type(`attr-${key}`, typed);
    await page.tap('consultation');
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/t1` });
    expect(page.value(key).getAttribute('aria-expanded')).toBe('true');
    expect(page.value(key).classList).toContain('invalid');
    expect(page.el.querySelector('.editor .error')!.textContent).toBe(error);
  });

  it('asks for the months of a length in months', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('length');
    await page.pick('templateLengths.Months');
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/t1` });
    expect(page.el.querySelector('.editor .error')!.textContent).toBe('validation.required');
  });

  it('names a newly chosen Age range after its editor is closed', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER, { links: {} });
    expect(page.value('ageRanges').textContent).toContain('catalog.ageRanges.allAges');
    await page.tap('ageRanges');
    const picker = page.harness.fixture.debugElement.query(
      By.css('app-definition-picker'),
    ).componentInstance;
    picker.selected.set([early]);
    picker.onChange(['r1']);
    await page.tick();
    await page.tap('ageRanges');
    expect(page.value('ageRanges').textContent).toContain('r1 ar');
    page.submit();
    expect(page.put().request.body.links).toEqual({ ageRanges: ['r1'] });
  });

  it('takes the changes back on cancel', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.button('common.cancel')!.click();
    await page.tick();
    expect(page.value('graceDays').textContent).toContain('7 أيام');
    expect(page.button('common.save')).toBeUndefined();
  });

  it('opens the value the API refuses', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.submit();
    page
      .put()
      .flush({ code: 'catalog.iep_templates.name_taken' }, { status: 409, statusText: 'Conflict' });
    await page.tick();
    expect(page.value('name').getAttribute('aria-expanded')).toBe('true');
    expect(page.el.querySelector('.editor .error')!.textContent).toBe(
      'definitions.errors.name_taken',
    );
  });

  it('starts a new template from the settings of the standard one, without its note', async () => {
    const page = await open('/catalog/iep-templates/new', MAINTAINER);
    expect(page.value('name').getAttribute('aria-expanded')).toBe('true');
    page.type('code', 'early');
    page.type('nameAr', 'المبكر');
    page.type('nameEn', 'Early');
    page.submit();
    const post = page.http.expectOne({ method: 'POST', url: API });
    expect(post.request.body).toEqual({
      code: 'EARLY',
      nameAr: 'المبكر',
      nameEn: 'Early',
      descriptionAr: null,
      descriptionEn: null,
      attributes: SETTINGS,
      links: { ageRanges: [] },
    });
  });

  it('lets the standard template change, but not its ages or its state', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER, {
      code: 'STANDARD',
      links: {},
    });
    expect(page.value('ageRanges')).toBeNull();
    expect(page.el.textContent).toContain('catalog.iepTemplates.standardNote');
    expect(page.button('definitions.actions.deactivate')).toBeUndefined();
    await page.flushUsage();
    expect(page.button('definitions.actions.delete')).toBeUndefined();
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.submit();
    expect(page.put().request.body).not.toHaveProperty('links');
  });

  it('deactivates another template, once nothing waits to be saved', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    page.button('definitions.actions.deactivate')!.click();
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${API}/t1/deactivate` }).flush({});
    await page.flush({ isActive: false });
    expect(page.button('definitions.actions.activate')).toBeDefined();
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    await page.tick();
    const activate = page.button('definitions.actions.activate')!;
    const review = page.button('definitions.actions.review')!;
    for (const action of [activate, review]) {
      expect(action.disabled).toBe(true);
      const reason = page.el.querySelector(`[id="${action.getAttribute('aria-describedby')}"]`)!;
      expect(reason.textContent).toContain('catalog.iepTemplates.saveFirst');
    }
    page.button('common.cancel')!.click();
    await page.tick();
    expect(page.button('definitions.actions.activate')!.disabled).toBe(false);
    expect(page.el.textContent).not.toContain('catalog.iepTemplates.saveFirst');
  });

  describe('left with changes', () => {
    const at = () => TestBed.inject(Router).url;
    const dialog = () => document.querySelector('mat-dialog-container');
    const leave = async (page: Awaited<ReturnType<typeof open>>) => {
      void TestBed.inject(Router).navigateByUrl('/catalog/iep-templates');
      await page.tick();
    };

    it.each(['t1', 'new'])('asks first: %s', async (id) => {
      const page = await open(`/catalog/iep-templates/${id}`, MAINTAINER);
      if (id === 't1') await page.tap('name');
      page.type('nameEn', 'Mine');
      await leave(page);
      expect(dialog()!.textContent).toContain('common.unsavedTitle');
      expect(at()).toBe(`/catalog/iep-templates/${id}`);
    });

    it('asks nothing when nothing was changed', async () => {
      const page = await open('/catalog/iep-templates/t1', MAINTAINER);
      await page.tap('name');
      await leave(page);
      expect(dialog()).toBeNull();
      await vi.waitFor(() => expect(at()).toBe('/catalog/iep-templates'), { timeout: 4000 });
    });

    it('asks nothing after a new template is created', async () => {
      const page = await open('/catalog/iep-templates/new', MAINTAINER);
      page.type('code', 'early');
      page.type('nameAr', 'المبكر');
      page.type('nameEn', 'Early');
      page.submit();
      page.http
        .expectOne({ method: 'POST', url: API })
        .flush(detailsOf('t1', 'iep_template', { attributes: SETTINGS }));
      await page.tick();
      expect(dialog()).toBeNull();
      expect(at()).toBe('/catalog/iep-templates/t1');
    });
  });

  it('shows that it is loading', async () => {
    const page = await openCatalog('/catalog/iep-templates/t1', ROUTES, READER);
    expect(page.el.querySelector('mat-progress-bar')).not.toBeNull();
  });

  it('is there without the offered templates', async () => {
    const page = await openCatalog('/catalog/iep-templates/t1', ROUTES, READER);
    page.http.expectOne(`${API}/offered`).flush(null, { status: 503, statusText: 'Unavailable' });
    page.http
      .expectOne(`${API}/t1`)
      .flush(detailsOf('t1', 'iep_template', { attributes: SETTINGS }));
    await page.tick();
    expect(page.el.querySelector('form')!.textContent).toContain('t1 ar');
  });
});

describe('deleting an IEP template', () => {
  const remove = async (page: Awaited<ReturnType<typeof open>>) => {
    page.button('definitions.actions.delete')!.click();
    await page.accept();
    return page.http.expectOne({ method: 'DELETE', url: `${API}/t1` });
  };

  it('goes back to the list once it is deleted', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.flushUsage();
    (await remove(page)).flush(null);
    await page.tick();
    expect(TestBed.inject(Router).url).toBe('/catalog/iep-templates');
  });

  it('stays on a template that came into use meanwhile', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.flushUsage();
    (await remove(page)).flush(
      { code: 'catalog.iep_templates.in_use' },
      { status: 409, statusText: 'Conflict' },
    );
    await page.tick();
    expect(TestBed.inject(Router).url).toBe('/catalog/iep-templates/t1');
    expect(page.button('definitions.actions.delete')).toBeDefined();
  });

  it('is not offered to a reader, whose page does not ask what uses the template', async () => {
    const page = await open('/catalog/iep-templates/t1', READER);
    page.http.expectNone(`${API}/t1/usage`);
    expect(page.button('definitions.actions.delete')).toBeUndefined();
  });

  it('is not offered while something uses the template, and the page says what', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER, { isActive: false }, []);
    expect(page.button('definitions.actions.delete')).toBeUndefined();
    await page.flushUsage([{ kind: 'catalog.default_template', count: 2 }]);
    const uses = page.el.querySelector('.usage')!.textContent!;
    expect(uses).toContain('catalog.default_template');
    expect(uses).toContain('2');
    expect(page.el.textContent).toContain('definitions.usage.cannotDelete');
    expect(page.button('definitions.actions.delete')).toBeUndefined();
  });

  it('is offered once a save took the last use away', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    await page.flushUsage([{ kind: 'catalog.default_template', count: 1 }]);
    await page.tap('graceDays');
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush(savedAs({ ...SETTINGS, graceDays: 9 }));
    await page.tick();
    page.http.expectOne(`${API}/t1/usage`).flush([]);
    await page.tick();
    expect(page.el.querySelector('.usage')).toBeNull();
    expect(page.button('definitions.actions.delete')).toBeDefined();
  });

  it('waits until it is known what uses the template, and says when that cannot be read', async () => {
    const page = await open('/catalog/iep-templates/t1', MAINTAINER);
    page.http.expectOne(`${API}/t1/usage`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    expect(page.el.querySelector('form')!.textContent).toContain('t1 ar');
    expect(page.button('definitions.actions.delete')).toBeUndefined();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http.expectNone(readsTemplate);
    page.http.expectOne(`${API}/t1/usage`).flush([]);
    await page.tick();
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    expect(page.button('definitions.actions.delete')).toBeDefined();
  });

  it('goes by the permission to delete, not by the one to manage', async () => {
    const config = {
      ...IEP_TEMPLATES,
      permissions: { ...IEP_TEMPLATES.permissions, delete: 'catalog.delete' },
    };
    const as = async (permissions: string[]) => {
      const page = await open('/catalog/iep-templates/t1', permissions, {}, [], config);
      await page.flushUsage();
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
});

describe('the list of IEP templates', () => {
  it('offers to deactivate and delete every template but the standard one', async () => {
    const page = await openCatalog('/catalog/iep-templates', ROUTES, MAINTAINER);
    await page.settle();
    page.http
      .expectOne((r) => r.url === API)
      .flush({
        items: [
          listItem('t1', 'iep_template', { attributes: SETTINGS, links: { ageRanges: [early] } }),
          listItem('s1', 'iep_template', { code: 'STANDARD', attributes: SETTINGS }),
        ],
        page: 1,
        pageSize: 20,
        totalCount: 2,
      });
    page.harness.detectChanges();
    const rows = [...page.el.querySelectorAll('tbody tr')].map((r) => r.textContent!);
    expect(rows[0]).toContain('r1 en');
    expect(rows[1]).toContain('catalog.ageRanges.allAges');
    const actions = (code: string) => {
      page.el.querySelector<HTMLElement>(`button[aria-label="common.actions ${code}"]`)!.click();
      page.harness.detectChanges();
      const items = [...document.querySelectorAll('.mat-mdc-menu-panel')].at(-1)!;
      return items.textContent!;
    };
    const standard = actions('STANDARD');
    expect(standard).not.toContain('definitions.actions.deactivate');
    expect(standard).not.toContain('definitions.actions.delete');
    const other = actions('T1');
    expect(other).toContain('definitions.actions.deactivate');
    expect(other).toContain('definitions.actions.delete');
  });
});
