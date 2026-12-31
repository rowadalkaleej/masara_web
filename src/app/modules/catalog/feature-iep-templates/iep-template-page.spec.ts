import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NotificationService } from '@core';
import { DefinitionDetails, DefinitionScreenConfig, definitionRoutes } from '@shared';
import { IEP_TEMPLATES } from '../configs/catalog-configs';
import { MAINTAINER, READER, detailsOf, openCatalog, summary } from '../testing/open-catalog';
import { canBePressed } from '@shared/testing';

const API = '/api/v1/catalog/iep-templates';
const LIST = '/catalog/iep-templates';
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
const early = summary('r1', 'age_range');
const later = summary('r2', 'age_range');
const STANDARD = {
  id: 's1',
  isStandard: true,
  settings: { ...SETTINGS, lengthMonths: null, whenToUse: { ar: 'للجميع' } },
  defaultOf: [],
};
const OFFERED = { id: 't1', isStandard: false, settings: SETTINGS, defaultOf: ['r1'] };
const DOWN = { status: 503, statusText: 'Unavailable' };
const CONFLICT = { status: 409, statusText: 'Conflict' };
/** The answer of a save. */
const savedAs = (attributes: Record<string, unknown>, version = 8) =>
  detailsOf('t1', 'iep_template', { attributes, links: { ageRanges: [early] }, version });

async function open(
  permissions: string[],
  extra: Partial<DefinitionDetails> = {},
  { url = `${LIST}/t1`, config = IEP_TEMPLATES } = {},
) {
  const page = await openCatalog(url, routesOf(config), permissions);
  const flushOffered = async (offered: object[] | null = [STANDARD, OFFERED]) => {
    await page.tick();
    const r = page.http.expectOne(`${API}/offered`);
    if (offered) r.flush(offered);
    else r.flush(null, DOWN);
    await page.tick();
  };
  const flush = async (change = extra) => {
    await page.tick();
    page.http.match(`${API}/t1`).forEach((r) =>
      r.flush(
        detailsOf('t1', 'iep_template', {
          attributes: SETTINGS,
          links: { ageRanges: [early] },
          ...change,
        }),
      ),
    );
    await flushOffered();
  };
  await flush();
  const button = (text: string) =>
    [...page.el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent!.includes(text),
    );
  const click = async (text: string) => {
    button(text)!.click();
    await page.tick();
  };
  /** What the page says of a setting while it is read. */
  const value = (label: string) =>
    [...page.el.querySelectorAll('dt')]
      .find((dt) => dt.textContent!.trim().endsWith(label))!
      .nextElementSibling!.textContent!.trim();
  /** Chooses one of the values of a setting. */
  const pick = async (key: string, text: string) => {
    [...page.el.querySelectorAll(`[aria-labelledby="attr-${key}-label"] mat-radio-button`)]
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
  return { ...page, flush, flushOffered, flushUsage, button, click, value, pick, put };
}
const edit = async (extra: Partial<DefinitionDetails> = {}) => {
  const page = await open(MAINTAINER, extra);
  await page.click('definitions.actions.edit');
  return page;
};
const field = (page: { el: HTMLElement }, id: string) =>
  page.el.querySelector<HTMLInputElement>(`[id="${id}"]`);

describe('the IEP template page', () => {
  it('opens for reading in five groups, without an action for a reader', async () => {
    const page = await open(READER);
    expect([...page.el.querySelectorAll('.parts h2')].map((h) => h.textContent!.trim())).toEqual(
      ['about', 'dates', 'guardian', 'progress', 'sections'].map(
        (key) => `catalog.iepTemplates.groups.${key}`,
      ),
    );
    expect(page.value('nameAr')).toBe('t1 ar');
    expect(page.value('.whenToUse')).toBe('catalog.iepTemplates.noNote');
    expect(page.value('.length')).toBe('catalog.values.templateLengths.EndOfAcademicYear');
    expect(page.value('.noticeDays')).toBe('14 يومًا');
    expect(page.value('.graceDays')).toBe('7 أيام');
    expect(page.value('.daysWithoutSession')).toBe('21 يومًا');
    expect(page.value('.familyRole')).toBe('catalog.values.sectionStates.Hidden');
    expect(page.value('.guardianSees')).toContain('catalog.values.guardianParts.Services');
    expect(page.el.querySelectorAll('button, input')).toHaveLength(0);
    expect(page.el.textContent).toContain('catalog.iepTemplates.note');
    expect(page.el.textContent).toContain('definitions.readOnly');
  });

  it('is edited in place, and saves the whole template', async () => {
    const page = await open(MAINTAINER, { descriptionAr: 'وصف' });
    expect(page.button('common.save')).toBeUndefined();
    await page.click('definitions.actions.edit');
    expect(document.activeElement!.id).toBe('nameAr');
    await page.pick('familyRole', 'sectionStates.Required');
    expect(field(page, 'attr-lengthMonths')).toBeNull();
    await page.pick('length', 'templateLengths.Months');
    page.type('attr-lengthMonths', '6');
    page.submit();
    const put = page.put();
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    const attributes = { ...SETTINGS, familyRole: 'Required', length: 'Months', lengthMonths: 6 };
    expect(put.request.body).toEqual({
      nameAr: 't1 ar',
      nameEn: 't1 en',
      descriptionAr: 'وصف',
      descriptionEn: null,
      attributes,
      links: { ageRanges: ['r1'] },
    });
    put.flush(savedAs(attributes));
    await page.tick();
    expect(page.button('common.save')).toBeUndefined();
    expect(page.value('.familyRole')).toBe('catalog.values.sectionStates.Required');
    expect(page.value('.length')).toBe('6 أشهر');
  });

  it('saves again from the answer of the save, without reading the template again', async () => {
    const page = await edit();
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush(savedAs({ ...SETTINGS, graceDays: 9 }));
    await page.tick();
    page.http.expectNone({ method: 'GET', url: `${API}/t1` });
    await page.click('definitions.actions.edit');
    page.type('attr-graceDays', '10');
    page.submit();
    const second = page.put();
    expect(second.request.headers.get('If-Match')).toBe('"8"');
    expect(second.request.body.attributes.graceDays).toBe(10);
  });

  it('keeps what was typed when someone else saved first, and reads theirs on request', async () => {
    const page = await edit();
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush({ code: 'common.concurrency_conflict' }, CONFLICT);
    await page.tick();
    page.http.expectNone({ method: 'GET', url: `${API}/t1` });
    expect(field(page, 'attr-graceDays')!.value).toBe('9');
    expect(page.el.querySelector('form [role="alert"]')!.textContent).toContain(
      'definitions.form.conflict',
    );
    page.el.querySelector<HTMLElement>('.reload')!.click();
    await page.flush({ attributes: { ...SETTINGS, graceDays: 5 }, version: 8 });
    expect(field(page, 'attr-graceDays')!.value).toBe('5');
    expect(page.el.querySelector('form [role="alert"]')).toBeNull();
  });

  it.each(['behaviourPlan', 'transitionPlan', 'consultation'])(
    'sets %s to hidden, shown or required',
    async (key) => {
      const page = await open(MAINTAINER);
      let version = 7;
      for (const state of ['Shown', 'Required', 'Hidden']) {
        await page.click('definitions.actions.edit');
        await page.pick(key, `sectionStates.${state}`);
        page.submit();
        const put = page.put();
        expect(put.request.body.attributes).toEqual({ ...SETTINGS, [key]: state });
        put.flush(savedAs({ ...SETTINGS, [key]: state }, ++version));
        await page.flushOffered();
        expect(page.value(`.${key}`)).toBe(`catalog.values.sectionStates.${state}`);
      }
    },
  );

  it('turns a rule off when its number is cleared', async () => {
    const page = await edit();
    page.type('attr-daysWithoutSession', '');
    page.submit();
    const put = page.put();
    expect(put.request.body.attributes).not.toHaveProperty('daysWithoutSession');
    const { daysWithoutSession: _, ...rest } = SETTINGS;
    void _;
    put.flush(savedAs(rest));
    await page.tick();
    expect(page.value('.daysWithoutSession')).toBe('catalog.iepTemplates.off');
  });

  it.each([
    ['noticeDays', '366', 'validation.out_of_range'],
    ['noticeDays', '1.5', 'validation.integer'],
    ['noticeDays', '', 'validation.required'],
    ['followUpCheckDays', '0', 'validation.out_of_range'],
    ['masteryRule', '', 'validation.required'],
  ])('refuses %s of "%s", and goes there', async (key, typed, error) => {
    const page = await edit();
    page.type(`attr-${key}`, typed);
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/t1` });
    expect(page.el.querySelector('.field .error')!.textContent).toBe(error);
    expect(document.activeElement!.id).toBe(`attr-${key}`);
  });

  it('asks for the months of a length in months', async () => {
    const page = await edit();
    await page.pick('length', 'templateLengths.Months');
    page.submit();
    await page.tick();
    page.http.expectNone({ method: 'PUT', url: `${API}/t1` });
    expect(page.el.querySelector('.field .error')!.textContent).toBe('validation.required');
  });

  it('is linked to another Age range', async () => {
    const page = await open(MAINTAINER, { links: {} });
    expect(page.value('.ageRanges')).toBe('catalog.ageRanges.allAges');
    await page.click('definitions.actions.edit');
    const picker = page.harness.fixture.debugElement.query(
      By.css('app-definition-picker'),
    ).componentInstance;
    picker.selected.set([early]);
    picker.onChange(['r1']);
    page.submit();
    expect(page.put().request.body.links).toEqual({ ageRanges: ['r1'] });
  });

  it('puts every value back on cancel', async () => {
    const page = await edit();
    page.type('nameAr', 'أخرى');
    page.type('attr-graceDays', '9');
    page.type('attr-masteryRule', '5');
    await page.pick('familyRole', 'sectionStates.Required');
    await page.click('common.cancel');
    expect(page.button('common.save')).toBeUndefined();
    expect(page.value('.graceDays')).toBe('7 أيام');
    await page.click('definitions.actions.edit');
    expect(field(page, 'nameAr')!.value).toBe('t1 ar');
    expect(field(page, 'attr-graceDays')!.value).toBe('7');
    expect(field(page, 'attr-masteryRule')!.value).toBe('3');
    page.submit();
    expect(page.put().request.body.attributes).toEqual(SETTINGS);
  });

  it('shows a refusal of the API on its field', async () => {
    const page = await edit();
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush({ code: 'catalog.iep_templates.name_taken' }, CONFLICT);
    await page.tick();
    expect(page.el.querySelector('.field .error')!.textContent).toBe(
      'definitions.errors.name_taken',
    );
    expect(document.activeElement!.id).toBe('nameAr');
  });

  it('starts a new template from the settings of the standard one, without its note', async () => {
    const page = await open(MAINTAINER, {}, { url: `${LIST}/new` });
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
    const page = await open(MAINTAINER, { code: 'STANDARD', links: {} });
    expect(page.el.textContent).toContain('catalog.iepTemplates.standardNote');
    expect(page.button('definitions.actions.deactivate')).toBeUndefined();
    await page.flushUsage();
    expect(page.button('definitions.actions.delete')).toBeUndefined();
    await page.click('definitions.actions.edit');
    expect(page.el.querySelector('app-definition-picker')).toBeNull();
    page.type('attr-graceDays', '9');
    page.submit();
    expect(page.put().request.body).not.toHaveProperty('links');
  });

  it('is deactivated and reviewed only while it is read', async () => {
    const page = await open(MAINTAINER);
    await page.click('definitions.actions.deactivate');
    await page.accept();
    page.http.expectOne({ method: 'POST', url: `${API}/t1/deactivate` }).flush({});
    await page.flush({ isActive: false });
    const actions = ['definitions.actions.activate', 'definitions.actions.review'];
    for (const action of actions) {
      expect(canBePressed(page.button(action)!)).toBe(true);
    }
    await page.click('definitions.actions.edit');
    for (const action of actions) expect(page.button(action)).toBeUndefined();
    await page.click('common.cancel');
    for (const action of actions) expect(page.button(action)).toBeDefined();
  });

  it('opens for editing at the address of the form, and leaves that address once it is saved', async () => {
    const page = await open(MAINTAINER, {}, { url: `${LIST}/t1/edit` });
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush(savedAs({ ...SETTINGS, graceDays: 9 }));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`${LIST}/t1`));
  });

  describe('as the default of an Age range', () => {
    const old = { ...summary('r3', 'age_range'), isActive: false, isEffectivelyActive: false };
    const links = { ageRanges: [early, later, old] };
    const rows = (page: { el: HTMLElement }) =>
      [...page.el.querySelectorAll<HTMLElement>('.ages li')].map((li) => ({
        href: li.querySelector('a')!.getAttribute('href'),
        isDefault: li.textContent!.includes('catalog.ageRanges.defaultTemplate'),
        button: li.querySelector('button'),
      }));

    it('is marked, and can be made the default of the others', async () => {
      const page = await open(MAINTAINER, { links });
      expect(rows(page).map((r) => [r.href, r.isDefault, !!r.button])).toEqual([
        ['/catalog/age-ranges/r1', true, false],
        ['/catalog/age-ranges/r2', false, true],
        ['/catalog/age-ranges/r3', false, true],
      ]);
      rows(page)[1].button!.click();
      page.http
        .expectOne({ method: 'PUT', url: '/api/v1/catalog/age-ranges/r2/default-template/t1' })
        .flush({ kinds: [] });
      await page.flushOffered([STANDARD, { ...OFFERED, defaultOf: ['r1', 'r2'] }]);
      expect(rows(page).map((r) => r.isDefault)).toEqual([true, true, false]);
    });

    it('tells why the API refused, and reads again what is the default', async () => {
      const page = await open(MAINTAINER, { links });
      rows(page)[1].button!.click();
      page.http
        .expectOne({ method: 'PUT', url: '/api/v1/catalog/age-ranges/r2/default-template/t1' })
        .flush({ code: 'catalog.age_ranges.template_not_linked' }, CONFLICT);
      await page.flushOffered();
      expect(
        TestBed.inject(NotificationService)
          .notifications()
          .map((n) => [n.severity, n.messageKey]),
      ).toEqual([['error', 'catalog.errors.age_ranges.template_not_linked']]);
      expect(rows(page).map((r) => r.isDefault)).toEqual([true, false, false]);
      expect(canBePressed(rows(page)[1].button!)).toBe(true);
      expect(canBePressed(page.button('definitions.actions.edit')!)).toBe(true);
    });

    it('shows a reader the mark, and no button', async () => {
      const page = await open(READER, { links });
      expect(rows(page).map((r) => [r.isDefault, !!r.button])).toEqual([
        [true, false],
        [false, false],
        [false, false],
      ]);
    });

    it('cannot be chosen while it is inactive', async () => {
      const page = await open(MAINTAINER, { links, isActive: false });
      expect(rows(page).some((r) => r.button)).toBe(false);
    });

    it('offers nothing when it is not known which ones it is the default of', async () => {
      const page = await openCatalog(`${LIST}/t1`, ROUTES, MAINTAINER);
      page.http.expectOne(`${API}/offered`).flush(null, DOWN);
      page.http
        .expectOne(`${API}/t1`)
        .flush(detailsOf('t1', 'iep_template', { attributes: SETTINGS, links }));
      await page.tick();
      expect(page.el.querySelector('form')!.textContent).toContain('t1 ar');
      expect(rows(page).some((r) => r.isDefault || r.button)).toBe(false);
    });
  });

  describe('left with changes', () => {
    const at = () => TestBed.inject(Router).url;
    const dialog = () => document.querySelector('mat-dialog-container');
    const leave = async (page: Awaited<ReturnType<typeof open>>) => {
      void TestBed.inject(Router).navigateByUrl(LIST);
      await page.tick();
    };

    it.each(['t1', 'new'])('asks first: %s', async (id) => {
      const page = await open(MAINTAINER, {}, { url: `${LIST}/${id}` });
      if (id === 't1') await page.click('definitions.actions.edit');
      page.type('nameEn', 'Mine');
      await leave(page);
      expect(dialog()!.textContent).toContain('common.unsavedTitle');
      expect(at()).toBe(`${LIST}/${id}`);
    });

    it('asks nothing when nothing was changed', async () => {
      const page = await edit();
      await leave(page);
      expect(dialog()).toBeNull();
      await vi.waitFor(() => expect(at()).toBe(LIST), { timeout: 4000 });
    });

    it('asks nothing after a new template is created', async () => {
      const page = await open(MAINTAINER, {}, { url: `${LIST}/new` });
      page.type('code', 'early');
      page.type('nameAr', 'المبكر');
      page.type('nameEn', 'Early');
      page.submit();
      page.http
        .expectOne({ method: 'POST', url: API })
        .flush(detailsOf('t1', 'iep_template', { attributes: SETTINGS }));
      await page.tick();
      expect(dialog()).toBeNull();
      await vi.waitFor(() => expect(at()).toBe(`${LIST}/t1`));
    });
  });

  it('shows that it is loading', async () => {
    const page = await openCatalog(`${LIST}/t1`, ROUTES, READER);
    expect(page.el.querySelector('app-skeleton')).not.toBeNull();
  });
});

describe('deleting an IEP template', () => {
  const DELETE = 'definitions.actions.delete';
  const remove = async (page: Awaited<ReturnType<typeof open>>) => {
    page.button(DELETE)!.click();
    await page.accept();
    return page.http.expectOne({ method: 'DELETE', url: `${API}/t1` });
  };

  it('goes back to the list once it is deleted', async () => {
    const page = await open(MAINTAINER);
    await page.flushUsage();
    (await remove(page)).flush(null);
    await page.tick();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(LIST));
  });

  it('stays on a template that came into use meanwhile', async () => {
    const page = await open(MAINTAINER);
    await page.flushUsage();
    (await remove(page)).flush({ code: 'catalog.iep_templates.in_use' }, CONFLICT);
    await page.tick();
    expect(TestBed.inject(Router).url).toBe(`${LIST}/t1`);
    expect(canBePressed(page.button(DELETE)!)).toBe(true);
  });

  it('is not offered to a reader, whose page does not ask what uses the template', async () => {
    const page = await open(READER);
    page.http.expectNone(`${API}/t1/usage`);
    expect(page.button(DELETE)).toBeUndefined();
  });

  it('is not offered while something uses the template, and the page says what', async () => {
    const page = await open(MAINTAINER, { isActive: false });
    expect(page.button(DELETE)).toBeUndefined();
    await page.flushUsage([{ kind: 'catalog.default_template', count: 2 }]);
    const uses = page.el.querySelector('.usage')!.textContent!;
    expect(uses).toContain('catalog.default_template');
    expect(uses).toContain('2');
    expect(page.el.textContent).toContain('definitions.usage.cannotDelete');
    expect(page.button(DELETE)).toBeUndefined();
  });

  it('is offered once a save took the last use away', async () => {
    const page = await open(MAINTAINER);
    await page.flushUsage([{ kind: 'catalog.default_template', count: 1 }]);
    await page.click('definitions.actions.edit');
    page.type('attr-graceDays', '9');
    page.submit();
    page.put().flush(savedAs({ ...SETTINGS, graceDays: 9 }));
    await page.tick();
    page.http.expectOne(`${API}/t1/usage`).flush([]);
    await page.tick();
    expect(page.el.querySelector('.usage')).toBeNull();
    expect(page.button(DELETE)).toBeDefined();
  });

  it('waits until it is known what uses the template, and says when that cannot be read', async () => {
    const page = await open(MAINTAINER);
    page.http.expectOne(`${API}/t1/usage`).flush(null, DOWN);
    await page.tick();
    expect(page.el.querySelector('form')!.textContent).toContain('t1 ar');
    expect(page.button(DELETE)).toBeUndefined();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    page.http.expectNone({ method: 'GET', url: `${API}/t1` });
    page.http.expectOne(`${API}/t1/usage`).flush([]);
    await page.tick();
    expect(page.el.querySelector('app-load-failed')).toBeNull();
    expect(page.button(DELETE)).toBeDefined();
  });

  it('goes by the permission to delete, not by the one to manage', async () => {
    const config = {
      ...IEP_TEMPLATES,
      permissions: { ...IEP_TEMPLATES.permissions, delete: 'catalog.delete' },
    };
    const as = async (permissions: string[]) => {
      const page = await open(permissions, {}, { config });
      await page.flushUsage();
      const shown = [page.button('definitions.actions.deactivate'), page.button(DELETE)].map(
        (b) => !!b,
      );
      TestBed.resetTestingModule();
      return shown;
    };
    expect(await as(MAINTAINER)).toEqual([true, false]);
    expect(await as([...READER, 'catalog.delete'])).toEqual([false, true]);
  });
});
