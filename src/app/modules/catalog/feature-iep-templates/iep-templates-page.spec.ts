import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import { definitionRoutes } from '@shared';
import { IEP_TEMPLATES } from '../configs/catalog-configs';
import { MAINTAINER, READER, listItem, openCatalog, summary } from '../testing/open-catalog';

const API = '/api/v1/catalog';
const LIST = '/catalog/iep-templates';
const ROUTES = [{ path: 'catalog/iep-templates', children: definitionRoutes(IEP_TEMPLATES) }];

const SETTINGS = {
  length: 'EndOfAcademicYear',
  behaviourPlan: 'Hidden',
  transitionPlan: 'Hidden',
  familyRole: 'Hidden',
  consultation: 'Hidden',
};
const template = (id: string, ranges: string[], attributes = {}, extra = {}) =>
  listItem(id, 'iep_template', {
    attributes: { ...SETTINGS, ...attributes },
    links: { ageRanges: ranges.map((r) => summary(r, 'age_range')) },
    isReviewed: true,
    ...extra,
  });
const TEMPLATES = [
  template('t1', ['r1', 'r2'], {
    length: 'Months',
    lengthMonths: 6,
    familyRole: 'Required',
    consultation: 'Shown',
    whenToUse: { ar: 'لمن هم دون الثالثة' },
  }),
  template('t2', ['r2']),
  template('t3', ['r1'], {}, { isActive: false, isEffectivelyActive: false, isReviewed: false }),
  template('t4', []),
  template('s1', [], {}, { code: 'STANDARD' }),
];
const range = (id: string, startMonths: number) =>
  listItem(id, 'age_range', { attributes: { startMonths, endMonths: startMonths + 36 } });
const OFFERED = [
  { id: 's1', isStandard: true, defaultOf: [] },
  { id: 't1', isStandard: false, defaultOf: ['r1'] },
  { id: 't2', isStandard: false, defaultOf: ['r2'] },
  { id: 't4', isStandard: false, defaultOf: [] },
];

async function open(permissions: string[], url = LIST) {
  const page = await openCatalog(url, ROUTES, permissions);
  const flush = async () => {
    await page.tick();
    const list = (segment: string, items: object[]) =>
      page.http
        .expectOne((r) => r.url === `${API}/${segment}`)
        .flush({ items, page: 1, pageSize: 100, totalCount: items.length });
    list('iep-templates', TEMPLATES);
    list('age-ranges', [range('r2', 36), range('r1', 0)]);
    page.http.expectOne(`${API}/iep-templates/offered`).flush(OFFERED);
    await page.tick();
  };
  await flush();
  const cards = () => [...page.el.querySelectorAll<HTMLElement>('app-catalog-template-card')];
  const names = () => cards().map((c) => c.querySelector('.name')!.textContent.trim());
  const card = (name: string) => cards()[names().indexOf(name)];
  /** Opens the filter with this label. Answers with its options. */
  const options = (label: string) => {
    const select = page.harness.fixture.debugElement
      .queryAll(By.directive(MatSelect))
      .find((s) => s.nativeElement.getAttribute('aria-label') === label)!;
    (select.componentInstance as MatSelect).open();
    page.harness.detectChanges();
    return [...document.querySelectorAll<HTMLElement>('mat-option')];
  };
  const choose = (label: string, option: string) =>
    options(label)
      .find((o) => o.textContent.trim() === option)!
      .click();
  /** Answers the list, once it is asked for with these parameters. */
  const answer = async (params: Record<string, string>, items: object[]) => {
    const r = await page.requestTo(`${API}/iep-templates`, params);
    r.flush({ items, page: 1, pageSize: 100, totalCount: items.length });
    await page.tick();
    return r.request.params;
  };
  return { ...page, names, card, options, choose, answer };
}

describe('the list of IEP templates', () => {
  it('says on a card when to use a template, its ages, its length and its extra sections', async () => {
    const page = await open(READER);
    expect(page.names()).toEqual(['s1 ar', 't1 ar', 't2 ar', 't3 ar', 't4 ar']);
    const facts = (name: string) =>
      [...page.card(name).querySelectorAll('dd')].map((dd) => dd.textContent);
    expect(facts('t1 ar')).toEqual([
      'r1 ar وr2 ar',
      '6 أشهر',
      'catalog.fields.familyRole وcatalog.fields.consultation',
    ]);
    expect(facts('t4 ar')).toEqual([
      'catalog.ageRanges.allAges',
      'catalog.values.templateLengths.EndOfAcademicYear',
      'catalog.iepTemplates.noSections',
    ]);
    expect(page.card('t1 ar').querySelector('.note')!.textContent.trim()).toBe(
      'لمن هم دون الثالثة',
    );
    expect(page.card('t2 ar').querySelector('.note')!.textContent.trim()).toBe(
      'catalog.iepTemplates.noNote',
    );
    expect(page.el.textContent).toContain('catalog.iepTemplates.note');
  });

  it('marks a card with the state, or with the Age range it is the default of', async () => {
    const page = await open(READER);
    const marks = (name: string) =>
      page.card(name).querySelector('.marks')!.textContent.replace(/\s+/g, ' ').trim();
    expect(marks('s1 ar')).toBe('catalog.iepTemplates.standard');
    expect(marks('t1 ar')).toMatch(/^catalog.ageRanges.defaultTemplate ?r1 ar$/);
    expect(marks('t3 ar')).toMatch(/^status.inactive ?definitions.review.notReviewed$/);
    expect(marks('t4 ar')).toBe('status.active');
  });

  it('opens the page of a template from its card', async () => {
    const page = await open(READER);
    page.card('t2 ar').querySelector('a')!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`${LIST}/t2`));
  });

  it('shows the templates of an Age range with those for every age, and keeps it in the address', async () => {
    const page = await open(READER);
    const options = page.options('catalog.ageRanges.singular');
    expect(options.map((o) => o.textContent.trim())).toEqual([
      'definitions.list.any',
      'r1 ar',
      'r2 ar',
    ]);
    options[2].click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`${LIST}?ageRange=r2`));
    await page.tick();
    // The default of the range comes first, although another template comes before it by code.
    expect(page.names()).toEqual(['t2 ar', 't1 ar', 't4 ar', 's1 ar']);
  });

  it('opens with the Age range of the address, and shows all for one that is gone', async () => {
    const page = await open(READER, `${LIST}?ageRange=r1`);
    expect(page.names()).toEqual(['t1 ar', 't3 ar', 't4 ar', 's1 ar']);
    TestBed.resetTestingModule();
    const gone = await open(READER, `${LIST}?ageRange=r9`);
    expect(gone.names()).toHaveLength(5);
  });

  it('is searched and filtered by state and review as the other lists are, and keeps it in the address', async () => {
    const page = await open(READER);
    const at = () => TestBed.inject(Router).url;
    const search = page.el.querySelector<HTMLInputElement>('input[aria-label="common.search"]')!;
    search.value = 'plan ';
    search.dispatchEvent(new Event('input'));
    expect((await page.answer({ search: 'plan' }, TEMPLATES.slice(0, 3))).get('sort')).toBe('code');
    expect(page.names()).toEqual(['t1 ar', 't2 ar', 't3 ar']);
    expect(at()).toContain('search=plan');
    // A space at the end is still there when the next word is typed.
    expect(search.value).toBe('plan ');

    page.choose('definitions.fields.status', 'status.inactive');
    await page.answer({ search: 'plan', status: 'inactive' }, [TEMPLATES[2]]);
    page.choose('definitions.review.label', 'definitions.review.notReviewed');
    await page.answer({ search: 'plan', status: 'inactive', review: 'needed' }, [TEMPLATES[2]]);
    page.choose('catalog.ageRanges.singular', 'r1 ar');
    await vi.waitFor(() => expect(at()).toContain('ageRange=r1'));
    for (const part of ['search=plan', 'status=inactive', 'review=needed']) {
      expect(at()).toContain(part);
    }
    await page.tick();
    expect(page.names()).toEqual(['t3 ar']);
  });

  it('opens with the filters of the address, and says when nothing matches', async () => {
    const page = await openCatalog(
      `${LIST}?search=plan&status=active&review=done&ageRange=r2`,
      ROUTES,
      READER,
    );
    const list = await page.requestTo(`${API}/iep-templates`, {
      search: 'plan',
      status: 'active',
      review: 'done',
    });
    list.flush({ items: [TEMPLATES[2]], page: 1, pageSize: 100, totalCount: 1 });
    page.http
      .expectOne((r) => r.url === `${API}/age-ranges`)
      .flush({ items: [range('r1', 0), range('r2', 36)], page: 1, pageSize: 100, totalCount: 2 });
    page.http.expectOne(`${API}/iep-templates/offered`).flush(OFFERED);
    await page.tick();
    expect(
      page.el.querySelector<HTMLInputElement>('input[aria-label="common.search"]')!.value,
    ).toBe('plan');
    // The only one that the API found is for another range.
    expect(page.el.querySelector('app-catalog-template-card')).toBeNull();
    expect(page.el.textContent).toContain('catalog.iepTemplates.noMatch');
  });

  it('offers a new template only to who may add one', async () => {
    const add = (el: HTMLElement) => el.querySelector(`a[href="${LIST}/new"]`);
    const reader = await open(READER);
    expect(add(reader.el)).toBeNull();
    expect(reader.el.textContent).toContain('definitions.readOnly');
    TestBed.resetTestingModule();
    expect(add((await open(MAINTAINER)).el)).not.toBeNull();
  });

  it('says that it loads, and tries again when it could not', async () => {
    const page = await openCatalog(LIST, ROUTES, READER);
    expect(page.el.querySelector('mat-progress-bar')).not.toBeNull();
    page.http
      .expectOne(`${API}/iep-templates/offered`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.tick();
    page.el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await page.tick();
    expect(
      page.http.match(`${API}/iep-templates/offered`).filter((r) => !r.cancelled),
    ).toHaveLength(1);
  });
});
