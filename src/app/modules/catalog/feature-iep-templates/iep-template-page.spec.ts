import { By } from '@angular/platform-browser';
import { DefinitionDetails, definitionRoutes } from '@shared';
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
const ROUTES = [{ path: 'catalog/iep-templates', children: definitionRoutes(IEP_TEMPLATES) }];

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
) {
  const page = await openCatalog(url, ROUTES, permissions);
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
  return { ...page, flush, value, tap, button, pick, put };
}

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
    put.flush(detailsOf('t1', 'iep_template'));
    await page.flush();
    expect(page.button('common.save')).toBeUndefined();
    expect(page.el.querySelector('.editor')).toBeNull();
  });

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
    ['noticeDays', '1.5', 'validation.out_of_range'],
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
    expect(page.button('definitions.actions.activate')!.disabled).toBe(true);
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

describe('the list of IEP templates', () => {
  it('offers to deactivate every template but the standard one', async () => {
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
    expect(actions('STANDARD')).not.toContain('definitions.actions.deactivate');
    expect(actions('T1')).toContain('definitions.actions.deactivate');
  });
});
