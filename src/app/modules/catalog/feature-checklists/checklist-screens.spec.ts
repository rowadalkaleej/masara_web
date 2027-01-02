import { CdkDropList } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { DefinitionSummary } from '@shared';
import { expectArrowsToFollow, expectFocusOn, whyNot } from '@shared/testing';
import { catalogRoutes } from '../catalog.routes';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';

const API = '/api/v1/catalog';
const CHECKLISTS = `${API}/checklists`;
const open = (url: string, permissions: string[]) =>
  openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], permissions);
type Page = Awaited<ReturnType<typeof open>>;

const RULE = { percent: 80, sessions: 3, consecutive: true };
const text = (en: string) => ({ ar: `${en} ع`, en });
const named = (id: string) => ({
  id,
  code: id.toUpperCase(),
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
});

const speech = summary('slt', 'discipline');
/** One skill area in the Academic domain, and one in another. */
const reading: DefinitionSummary = { ...summary('reading', 'skill_area'), parentId: 'acd' };
const talking: DefinitionSummary = { ...summary('talking', 'skill_area'), parentId: 'com' };
const strategy = summary('modelling', 'teaching_strategy');
const subject = { ...summary('arabic', 'subject'), type: 'education.subject' };
const NAMES = [speech, reading, talking, strategy, subject];

/** An item as the API reads it. */
const item = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  section: text('Listening'),
  name: text(id),
  type: 'YesNo',
  unit: null,
  target: null,
  direction: null,
  ageFromMonths: null,
  ageToMonths: null,
  skillArea: named('talking'),
  goal: null,
  goalId: null,
  subject: null,
  strategy: null,
  homeActivity: null,
  objectiveId: null,
  ...extra,
});
type Item = ReturnType<typeof item>;

/** An item as it is sent back unchanged. */
const sent = (i: Item) => ({
  id: i.id,
  section: i.section,
  name: i.name,
  type: i.type,
  unit: i.unit,
  target: i.target,
  direction: i.direction,
  ageFromMonths: i.ageFromMonths,
  ageToMonths: i.ageToMonths,
  skillArea: i.skillArea.id,
  goal: i.goal,
  subject: i.subject,
  strategy: (i.strategy as { id: string } | null)?.id ?? null,
  homeActivity: i.homeActivity,
});

function sectionsOf(items: Item[]) {
  const names = [...new Set(items.map((i) => i.section.en))];
  return names.map((en) => ({ name: text(en), items: items.filter((i) => i.section.en === en) }));
}

const points = item('Points', { ageFromMonths: 12, ageToMonths: 24 });
const waves = item('Waves');
const names = item('Names', {
  section: text('Speaking'),
  goal: text('Speaks'),
  goalId: 'g1',
  strategy: named('modelling'),
  homeActivity: { ar: 'اقرأ معه', en: null },
  objectiveId: 'o1',
});

const checklist = (items: Item[], extra: Record<string, unknown> = {}) =>
  ({
    ...detailsOf('c1', 'checklist', {
      attributes: { discipline: 'slt', masteryRule: RULE },
      references: { discipline: [speech] },
    }),
    currentVersion: 1,
    currentVersionIsUsed: false,
    sections: sectionsOf(items),
    ...extra,
  }) as object;

async function render(page: Page) {
  page.harness.detectChanges();
  await page.harness.fixture.whenStable();
  page.harness.detectChanges();
}

/** Answers what names the chosen entries, and what tells the skill areas of the Academic domain. */
async function answer(page: Page) {
  for (let i = 0; i < 3; i++) {
    await render(page);
    for (const { request, flush } of page.http
      .match((r) => r.url.endsWith('/lookup') && !!r.params.get('ids'))
      .map((r) => ({ request: r.request, flush: r.flush.bind(r) }))) {
      const ids = request.params.get('ids')!.split(',');
      flush(NAMES.filter((n) => ids.includes(n.id)));
    }
    page.http
      .match((r) => r.url === `${API}/domains/lookup`)
      .forEach((r) => r.flush([{ ...summary('acd', 'domain'), code: 'ACD' }]));
    page.http
      .match((r) => r.url === `${API}/skill-areas/lookup` && r.params.get('parentId') === 'acd')
      .forEach((r) => r.flush([reading]));
  }
  await render(page);
}

const errorsIn = (page: Page, within = 'form') =>
  [...page.el.querySelectorAll(`${within} .error`)].map((e) => e.textContent!.trim());

function form(page: Page) {
  const click = async (element: Element | null | undefined) => {
    (element as HTMLElement).click();
    await answer(page);
  };
  const picker = (inputId: string) =>
    page.harness.fixture.debugElement
      .queryAll(By.css('app-definition-picker'))
      .find((p) => p.componentInstance.inputId() === inputId)?.componentInstance;
  const sections = () => [...page.el.querySelectorAll<HTMLElement>('.section')];
  const rows = () => [...page.el.querySelectorAll<HTMLElement>('li.item')];
  const row = (name: string) => rows().find((r) => r.textContent!.includes(name))!;
  return {
    sections,
    rows,
    row,
    click,
    picker,
    /** The items as they stand on the form, by section. */
    outline: () =>
      sections().map((s) => [
        s.querySelector('h3')!.textContent!.trim(),
        ...[...s.querySelectorAll('li.item .title')].map((t) => t.textContent!.trim()),
      ]),
    pick: async (inputId: string, chosen: DefinitionSummary | DefinitionSummary[] | null) => {
      const target = picker(inputId);
      target.selected.set(chosen === null ? [] : [chosen].flat());
      target.emit();
      await answer(page);
    },
    choose: async (id: string, option: string) => {
      await click(page.el.querySelector(`[id="${id}"] .mat-mdc-select-trigger`));
      await click(
        [...document.querySelectorAll('mat-option')].find((o) => o.textContent!.includes(option)),
      );
    },
    press: (within: Element, label: string) =>
      click(within.querySelector(`button[aria-label*="${label}"]`)),
    addSection: async (en: string) => {
      await click(page.el.querySelector('.add-section'));
      const i = sections().length - 1;
      page.type(`section-${i}-ar`, text(en).ar);
      page.type(`section-${i}-en`, en);
    },
    addItem: (section: number) => click(sections()[section].querySelector('.add-item')),
    openItem: (name: string) => click(row(name).querySelector('.item-name')),
    menu: async (name: string, action: string) => {
      await click(row(name).querySelector('.item-menu'));
      await click(
        [...document.querySelectorAll('[mat-menu-item]')].find((m) =>
          m.textContent!.includes(action),
        ),
      );
    },
  };
}

async function create() {
  const page = await open('/catalog/checklists/new', MAINTAINER);
  await answer(page);
  const parts = form(page);
  const post = () => page.http.expectOne((r) => r.method === 'POST' && r.url === CHECKLISTS);
  const fill = async () => {
    page.type('code', 'SPEECH');
    page.type('nameAr', 'قائمة النطق');
    page.type('nameEn', 'Speech checklist');
    page.type('attr-masteryRule-percent', '80');
    page.type('attr-masteryRule', '3');
    await parts.pick('attr-discipline', speech);
  };
  return { ...page, ...parts, post, fill };
}

async function edit(items: Item[], extra = {}) {
  const page = await open('/catalog/checklists/c1/edit', MAINTAINER);
  page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist(items, extra));
  await answer(page);
  const put = () => {
    page.submit();
    return page.http.expectOne((r) => r.method === 'PUT' && r.url === `${CHECKLISTS}/c1`);
  };
  const refused = async () => {
    page.submit();
    await answer(page);
    page.http.expectNone((r) => r.method === 'PUT');
  };
  return { ...page, ...form(page), put, refused, items: () => put().request.body.items };
}

describe('building a checklist by hand', () => {
  it('asks for a name, a discipline and a whole mastery rule', async () => {
    const page = await create();
    page.submit();
    expect(errorsIn(page)).toEqual(Array(5).fill('validation.required'));
    page.type('attr-masteryRule', '3');
    page.submit();
    expect(errorsIn(page)).toContain('validation.required');
    page.type('attr-masteryRule-percent', '101');
    page.submit();
    expect(errorsIn(page)).toContain('validation.out_of_range');
    page.http.expectNone((r) => r.method === 'POST');
  });

  it('saves a checklist without items', async () => {
    const page = await create();
    await page.fill();
    page.submit();
    expect(page.post().request.body).toEqual({
      code: 'SPEECH',
      nameAr: 'قائمة النطق',
      nameEn: 'Speech checklist',
      descriptionAr: null,
      descriptionEn: null,
      attributes: { discipline: 'slt', masteryRule: RULE },
      links: { ageRanges: [] },
      items: [],
    });
  });

  it('adds an item with every field, and opens the saved checklist', async () => {
    const page = await create();
    await page.fill();
    await page.addSection('Listening');
    await page.addItem(0);
    page.type('item-name', ' يشير ');
    page.type('item-name-en', 'Points');
    await page.pick('item-skillArea', talking);
    page.type('item-ageFromMonths', '12');
    page.type('item-ageToMonths', '24');
    page.type('item-goal', 'يفهم');
    page.type('item-goal-en', 'Understands');
    await page.pick('item-strategy', strategy);
    page.type('item-homeActivity', 'اقرأ معه');
    page.submit();
    const post = page.post();
    expect(post.request.body.items).toEqual([
      {
        id: null,
        section: text('Listening'),
        name: { ar: 'يشير', en: 'Points' },
        type: 'YesNo',
        unit: null,
        target: null,
        direction: null,
        ageFromMonths: 12,
        ageToMonths: 24,
        skillArea: 'talking',
        goal: { ar: 'يفهم', en: 'Understands' },
        subject: null,
        strategy: 'modelling',
        homeActivity: { ar: 'اقرأ معه', en: null },
      },
    ]);
    post.flush(checklist([points]));
    await render(page);
    expect(page.http.match(`${CHECKLISTS}/c1`).length).toBeGreaterThan(0);
  });

  it('asks a quantity for its unit, target and direction, and the other types for none', async () => {
    const page = await edit([waves]);
    await page.openItem('Waves');
    expect(page.el.querySelector('[id="item-target"]')).toBeNull();
    await page.choose('item-type', 'skillItemTypes.Quantity');
    await page.refused();
    expect(errorsIn(page, 'app-checklist-item-form')).toEqual(Array(3).fill('validation.required'));

    page.type('item-unit', 'كلمات');
    page.type('item-target', '50');
    await page.choose('item-direction', 'directions.HigherIsBetter');
    expect(page.items()).toEqual([
      {
        ...sent(waves),
        type: 'Quantity',
        unit: { ar: 'كلمات', en: null },
        target: 50,
        direction: 'HigherIsBetter',
      },
    ]);
  });

  it('sends no unit, target or direction once a quantity becomes a rating', async () => {
    const page = await edit([
      item('Words', {
        type: 'Quantity',
        unit: text('words'),
        target: 50,
        direction: 'HigherIsBetter',
      }),
    ]);
    await page.openItem('Words');
    await page.choose('item-type', 'skillItemTypes.Rating');
    expect(page.items()).toEqual([{ ...sent(item('Words')), type: 'Rating' }]);
  });

  it('asks for the subject of a goal in the Academic domain, and only there', async () => {
    const page = await edit([names]);
    await page.openItem('Names');
    expect(page.picker('item-subject')).toBeUndefined();
    await page.pick('item-skillArea', reading);
    await page.refused();
    expect(errorsIn(page, 'app-checklist-item-form')).toEqual(['validation.required']);

    await page.pick('item-subject', subject);
    const put = page.put();
    expect(put.request.body.items[0]).toMatchObject({ skillArea: 'reading', subject: 'arabic' });
    put.flush(null, { status: 503, statusText: 'Unavailable' });

    await page.pick('item-skillArea', talking);
    expect(page.items()[0]).toMatchObject({ skillArea: 'talking', subject: null });
  });

  it('takes the strategy and the home activity away with the goal', async () => {
    const page = await edit([names]);
    await page.openItem('Names');
    page.type('item-goal', '');
    page.type('item-goal-en', '');
    expect(page.picker('item-strategy')).toBeUndefined();
    expect(page.items()).toEqual([
      { ...sent(names), goal: null, strategy: null, homeActivity: null },
    ]);
  });

  it('puts an existing skill item of the discipline on the checklist', async () => {
    const page = await edit([waves]);
    await page.click(page.sections()[0].querySelector('.add-existing'));
    const search = await page.requestTo(`${API}/skill-items`);
    expect(search.request.params.get('discipline')).toBe('slt');
    expect(search.request.params.get('status')).toBe('active');
    search.flush({ items: [], page: 1, pageSize: 100, totalCount: 0 });

    await page.pick('existing-items', [summary('known', 'skill_item')]);
    await page.click(page.el.querySelector('.put-existing'));
    page.http.expectOne(`${API}/skill-items/known`).flush(
      detailsOf('known', 'skill_item', {
        parentId: 'talking',
        ancestors: [summary('com', 'domain'), talking],
        attributes: { type: 'Rating', discipline: 'slt', ageFromMonths: 6, ageToMonths: 9 },
      }),
    );
    await answer(page);
    expect(page.items()).toEqual([
      sent(waves),
      sent(
        item('known', {
          name: { ar: 'known ar', en: 'known en' },
          type: 'Rating',
          ageFromMonths: 6,
          ageToMonths: 9,
        }),
      ),
    ]);
  });

  it('offers existing skill items only once the discipline is chosen', async () => {
    const page = await create();
    await page.addSection('Listening');
    await page.click(page.sections()[0].querySelector('.add-existing'));
    expect(page.picker('existing-items')).toBeUndefined();
    expect(page.el.textContent).toContain('catalog.checklists.disciplineFirst');
  });

  it('has no field for level words', async () => {
    const page = await edit([names]);
    await page.openItem('Names');
    const ids = [...page.el.querySelectorAll('form [id^="item-"]')].map((e) => e.id);
    expect(ids.filter((id) => /level|severity/i.test(id))).toEqual([]);
  });
});

describe('editing the items of a checklist', () => {
  it('shows them by section in tool order, and sends them back as they were', async () => {
    const page = await edit([points, waves, names]);
    expect(page.outline()).toEqual([
      ['Listening ع', 'Points ع', 'Waves ع'],
      ['Speaking ع', 'Names ع'],
    ]);
    expect(page.row('Points').textContent).toContain('talking ar');
    expect(page.row('Points').textContent).toContain('12–24');
    const put = page.put();
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body.items).toEqual([points, waves, names].map(sent));
  });

  it('edits one item and leaves the others', async () => {
    const page = await edit([points, waves]);
    await page.openItem('Points');
    page.type('item-name-en', 'Points to a picture');
    expect(page.items()).toEqual([
      { ...sent(points), name: { ...points.name, en: 'Points to a picture' } },
      sent(waves),
    ]);
  });

  it('says in the menu of the first and of the last item why they do not move further, and does nothing', async () => {
    const page = await edit([points, waves]);
    const before = page.outline();
    const why = (name: string) => {
      const entry = [...document.querySelectorAll('[mat-menu-item]')].find((m) =>
        m.textContent!.includes(name),
      )!;
      return whyNot(entry);
    };
    await page.menu('Points', 'definitions.order.up');
    expect(page.outline()).toEqual(before);
    // The menu is still open.
    expect(why('definitions.order.up')).toBe('definitions.order.isFirst');
    expect(why('definitions.order.down')).toBeNull();
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await vi.waitFor(() => expect(document.querySelector('[mat-menu-item]')).toBeNull());
    await page.menu('Waves', 'definitions.order.down');
    expect(page.outline()).toEqual(before);
    expect(why('definitions.order.down')).toBe('definitions.order.isLast');
    expect(why('definitions.order.up')).toBeNull();
  });

  it('moves an item up and down, and from one section into the next', async () => {
    const page = await edit([points, waves, names]);
    await page.menu('Waves', 'definitions.order.up');
    expect(page.outline()[0]).toEqual(['Listening ع', 'Waves ع', 'Points ع']);
    await page.menu('Points', 'definitions.order.down');
    expect(page.outline()).toEqual([
      ['Listening ع', 'Waves ع'],
      ['Speaking ع', 'Points ع', 'Names ع'],
    ]);
    expect(page.items().map((i: { section: object }) => i.section)).toEqual([
      text('Listening'),
      text('Speaking'),
      text('Speaking'),
    ]);
  });

  it('opens a collapsed section when an item is moved into it', async () => {
    const page = await edit([points, waves, names]);
    await page.click(page.sections()[1].querySelector('.toggle'));
    await page.menu('Waves', 'definitions.order.down');
    expect(page.outline()[1]).toEqual(['Speaking ع', 'Waves ع', 'Names ع']);
  });

  it('stays at the top while a field of the checklist itself is at fault', async () => {
    const page = await edit([points, item('Blank', { name: { ar: '', en: '' } })]);
    page.type('nameAr', '');
    await page.refused();
    expect(page.el.querySelector('app-checklist-item-form')).toBeNull();
    await page.click(page.el.querySelector('.show-first'));
    expect(page.el.querySelector('app-checklist-item-form')).not.toBeNull();
  });

  it('drops an item where it is dragged', async () => {
    const page = await edit([points, waves, names]);
    const lists = page.harness.fixture.debugElement
      .queryAll(By.directive(CdkDropList))
      .map((d) => d.injector.get(CdkDropList));
    lists[1].dropped.emit({
      item: { data: Number(page.row('Points').dataset['key']) },
      container: lists[1],
      currentIndex: 1,
    } as never);
    await answer(page);
    expect(page.outline()).toEqual([
      ['Listening ع', 'Waves ع'],
      ['Speaking ع', 'Names ع', 'Points ع'],
    ]);
  });

  it('moves an item to the section chosen in its form', async () => {
    const page = await edit([points, waves, names]);
    await page.openItem('Points');
    await page.choose('item-section', 'Speaking');
    expect(page.outline()).toEqual([
      ['Listening ع', 'Waves ع'],
      ['Speaking ع', 'Names ع', 'Points ع'],
    ]);
  });

  it('renames and reorders sections with all their items', async () => {
    const page = await edit([points, waves, names]);
    await page.press(page.sections()[1], 'definitions.order.up');
    await page.press(page.sections()[1], 'catalog.checklists.renameSection');
    page.type('section-1-en', 'Hearing');
    const items = page.items();
    expect(items.map((i: { id: string }) => i.id)).toEqual(['Names', 'Points', 'Waves']);
    expect(items[1].section).toEqual({ ar: text('Listening').ar, en: 'Hearing' });
  });

  it('keeps the focus on a section that is moved, for the next step', async () => {
    const page = await edit([points, names, item('Runs', { section: text('Moving') })]);
    const order = () =>
      page.sections().map((s) => s.querySelector('h3')!.textContent.trim().replace(' ع', ''));
    expect(order()).toEqual(['Listening', 'Speaking', 'Moving']);
    await expectArrowsToFollow(
      (button) => page.click(button),
      order,
      ['Listening', 'Speaking', 'Moving'],
      (name) => `${name} ع`,
    );
  });

  it('removes an item at once, and a section with items after a question', async () => {
    const page = await edit([points, waves, names]);
    await page.menu('Waves', 'common.remove');
    expect(page.outline()[0]).toEqual(['Listening ع', 'Points ع']);
    await page.press(page.sections()[0], 'common.remove');
    expect(page.sections()).toHaveLength(2);
    await page.accept();
    await answer(page);
    expect(page.items()).toEqual([sent(names)]);
  });

  it('gives the focus of a removed item to the next one of its section, and of the last one to its "Add"', async () => {
    const page = await edit([points, waves, names]);
    const menuOf = (name: string) => page.row(name).querySelector('.item-menu');
    await page.menu('Points', 'common.remove');
    expect(document.activeElement).toBe(menuOf('Waves'));
    await page.menu('Waves', 'common.remove');
    expect(document.activeElement).toBe(page.sections()[0].querySelector('.add-item'));
  });

  it('gives the focus of a removed section to the next one, and of the last one to "Add"', async () => {
    const page = await edit([points, names]);
    const remove = async () => {
      const [first] = page.sections();
      const button = first.querySelector<HTMLElement>('[aria-label^="common.remove"]')!;
      button.focus();
      await page.click(button);
      await page.accept();
      await answer(page);
    };
    await remove();
    expect(expectFocusOn('common.remove').closest('.section')).toBe(page.sections()[0]);
    await remove();
    expect(page.sections()).toHaveLength(0);
    expect(document.activeElement).toBe(page.el.querySelector('.add-section'));
  });

  it('refuses what the API would, marks the items at fault and opens the first', async () => {
    const page = await edit([points, waves, names]);
    await page.openItem('Points');
    page.type('item-ageToMonths', '');
    await page.openItem('Waves');
    page.type('item-name', '');
    await page.pick('item-skillArea', null);
    await page.click(page.row('Waves').querySelector('.item-name'));
    await page.refused();
    expect(page.rows().map((r) => r.classList.contains('invalid'))).toEqual([true, true, false]);
    expect(errorsIn(page, 'app-checklist-item-form')).toEqual(['validation.required']);
    expect(page.row('Points').querySelector('app-checklist-item-form')).not.toBeNull();
    const problems = page.rows()[1].querySelector('.problems')!.textContent!;
    expect(problems).toContain('validation.both_languages');
    expect(problems).toContain('catalog.fields.skillArea');
    expect(page.el.querySelector('.bar')!.textContent).toContain('catalog.checklists.toFix');
  });

  it('refuses a section without items, without a name in both languages, or with a name twice', async () => {
    const page = await edit([points, names]);
    await page.addSection('Speaking');
    await page.refused();
    const last = () => page.sections().at(-1)!.querySelector('.problems')!.textContent!;
    expect(last()).toContain('catalog.checklists.sectionEmpty');
    expect(last()).toContain('catalog.checklists.sectionTwice');
    page.type('section-2-ar', '');
    expect(last()).toContain('validation.both_languages');
  });

  it("shows the API's errors on the items they are about, until those change", async () => {
    const page = await edit([points, waves]);
    page.put().flush(
      {
        code: 'validation.failed',
        errors: [
          { field: 'items[1].name', code: 'catalog.skill_items.name_taken' },
          { field: 'attributes.discipline', code: 'catalog.checklists.discipline_fixed' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await answer(page);
    expect(page.rows().map((r) => r.classList.contains('invalid'))).toEqual([false, true]);
    expect(errorsIn(page)).toEqual([
      'catalog.errors.checklists.discipline_fixed',
      'definitions.errors.name_taken',
    ]);
    page.type('item-name-en', 'Waves goodbye');
    expect(page.rows()[1].classList.contains('invalid')).toBe(false);
    expect(page.items()).toHaveLength(2);
  });

  it('keeps one item open at a time in a tool of 133 items', async () => {
    const many = Array.from({ length: 133 }, (_, i) =>
      item(`Item-${i}`, { section: text(`Section ${Math.floor(i / 20)}`) }),
    );
    const page = await edit(many);
    expect(page.rows()).toHaveLength(133);
    await page.openItem('Item-5 ');
    await page.openItem('Item-120 ');
    expect(page.el.querySelectorAll('app-checklist-item-form')).toHaveLength(1);
    expect(page.items()).toEqual(many.map(sent));
  });

  it('collapses a section, and all of them', async () => {
    const page = await edit([points, waves, names]);
    await page.click(page.sections()[0].querySelector('.toggle'));
    expect(page.rows()).toHaveLength(1);
    await page.click(page.el.querySelector('.toggle-all'));
    expect(page.rows()).toHaveLength(0);
    await page.click(page.el.querySelector('.toggle-all'));
    expect(page.rows()).toHaveLength(3);
  });

  it('does not save the checklist when Enter is pressed in an item', async () => {
    const page = await edit([points]);
    await page.openItem('Points');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    page.el.querySelector('[id="item-name"]')!.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
  });
});

describe('the versions of a checklist in its form', () => {
  const notice = (page: Page) => page.el.querySelector('.version-note')!.textContent;

  it('says that a used version stays, and that saving creates the next', async () => {
    const page = await edit([points], { currentVersion: 2, currentVersionIsUsed: true });
    expect(notice(page)).toContain('catalog.checklists.savesNewVersion');
    expect(page.el.querySelector<HTMLInputElement>('[id="attr-discipline"]')!.disabled).toBe(true);
    expect(page.put().request.body.attributes.discipline).toBe('slt');
  });

  it('says that an unused version is changed in place', async () => {
    const page = await edit([points]);
    expect(notice(page)).toContain('catalog.checklists.savesInPlace');
  });

  it('keeps the edits when someone else changed the checklist, and reads it again when asked', async () => {
    const page = await edit([points]);
    await page.openItem('Points');
    page.type('item-name-en', 'Mine');
    page
      .put()
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await answer(page);
    page.http.expectNone(`${CHECKLISTS}/c1`);
    expect(page.el.querySelector<HTMLInputElement>('[id="item-name-en"]')!.value).toBe('Mine');
    await page.click(page.el.querySelector('.reload'));
    page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist([points, waves]));
    await answer(page);
    expect(page.rows()).toHaveLength(2);
  });

  it('never offers an empty form for a checklist that could not be read', async () => {
    const page = await open('/catalog/checklists/c1/edit', MAINTAINER);
    expect(page.el.querySelector('form')).toBeNull();
    page.http.expectOne(`${CHECKLISTS}/c1`).flush(null, { status: 503, statusText: 'Unavailable' });
    await render(page);
    expect(page.el.querySelector('form')).toBeNull();
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist([points]));
    await answer(page);
    expect(page.el.querySelector('form')).not.toBeNull();
  });
});

describe('leaving the form of a checklist', () => {
  const at = () => TestBed.inject(Router).url;
  const dialog = () => document.querySelector('mat-dialog-container');
  const cancel = async (page: Page) => {
    page.el.querySelector<HTMLElement>('.actions a')!.click();
    await page.tick();
  };
  const closing = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('asks nothing when nothing was changed, even with an item open', async () => {
    const page = await edit([points]);
    await page.openItem('Points');
    expect(closing()).toBe(false);
    await cancel(page);
    expect(dialog()).toBeNull();
    expect(at()).toBe('/catalog/checklists/c1');
  });

  it.each([
    ['a field', (page: Page) => page.type('nameEn', 'Mine')],
    [
      'an item',
      async (page: Page) => {
        await form(page).openItem('Points');
        page.type('item-name-en', 'Mine');
      },
    ],
  ])('asks before a change to %s is lost', async (_, change) => {
    const page = await edit([points]);
    await change(page);
    expect(closing()).toBe(true);
    await cancel(page);
    expect(dialog()!.textContent).toContain('common.unsavedTitle');
    expect(at()).toBe('/catalog/checklists/c1/edit');
    await page.accept();
    await render(page);
    expect(at()).toBe('/catalog/checklists/c1');
  });

  it('asks nothing once it is saved', async () => {
    const page = await edit([points]);
    page.type('nameEn', 'Mine');
    page.put().flush(checklist([points]));
    await render(page);
    expect(dialog()).toBeNull();
    expect(at()).toBe('/catalog/checklists/c1');
  });
});

describe('the page and the list of checklists', () => {
  const VERSIONS = [
    {
      number: 2,
      isCurrent: true,
      isUsed: false,
      itemCount: 3,
      createdAt: '2026-12-25T00:00:00Z',
      createdBy: 'u1',
      createdByName: 'Layla',
      createdByNameEn: null,
    },
    {
      number: 1,
      isCurrent: false,
      isUsed: true,
      itemCount: 1,
      createdAt: '2026-12-01T00:00:00Z',
      createdBy: null,
      createdByName: null,
      createdByNameEn: null,
    },
  ];

  async function openPage(permissions = READER) {
    const page = await open('/catalog/checklists/c1', permissions);
    page.http
      .expectOne(`${CHECKLISTS}/c1`)
      .flush(checklist([points, waves, names], { currentVersion: 2 }));
    page.http.expectOne(`${CHECKLISTS}/c1/usage`).flush([]);
    await render(page);
    const tab = async (label: string) => {
      [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
        .find((t) => t.textContent!.includes(label))!
        .click();
      await render(page);
    };
    return { ...page, tab };
  }

  const read = (page: Page) =>
    [...page.el.querySelectorAll('app-checklist-sections tbody')].map((s) => ({
      section: s.querySelector('th[scope="rowgroup"]')!.textContent!.trim(),
      items: [...s.querySelectorAll('tr.item')].map((r) => r.textContent!),
    }));

  it('shows the discipline and the mastery rule', async () => {
    const page = await openPage();
    const overview = page.el.querySelector('dl.fields')!.textContent!;
    expect(overview).toContain('slt ar');
    expect(overview).toContain('catalog.objectives.masteryRule.percentText');
  });

  it('shows the items by section, each with its skill area and ages, to a reader', async () => {
    const page = await openPage();
    await page.tab('catalog.checklists.items (3)');
    const [listening, speaking] = read(page);
    expect(listening.section).toContain('Listening ع');
    expect(listening.items).toHaveLength(2);
    expect(listening.items[0]).toContain('Points ع');
    expect(listening.items[0]).toContain('talking ar');
    expect(listening.items[0]).toContain('12–24');
    expect(speaking.items[0]).toContain('Speaks ع');
    expect(speaking.items[0]).toContain('modelling ar');
    expect(speaking.items[0]).toContain('اقرأ معه');
    expect(page.el.querySelector('a[href="/catalog/skill-items/Points"]')).not.toBeNull();
    expect(page.el.querySelector('a[href$="/edit"]')).toBeNull();
  });

  it('lists the versions, with the current one marked', async () => {
    const page = await openPage();
    page.http.expectOne(`${CHECKLISTS}/c1/versions`).flush(VERSIONS);
    await render(page);
    await page.tab('catalog.checklists.versions (2)');
    const rows = [...page.el.querySelectorAll('tbody tr')].map((r) => r.textContent!);
    expect(rows[0]).toContain('catalog.checklists.current');
    expect(rows[0]).toContain('Layla');
    expect(rows[1]).not.toContain('catalog.checklists.current');
    expect(rows[1]).toContain('catalog.checklists.used');
    expect(page.el.querySelector('a[href="/catalog/checklists/c1/versions/1"]')).not.toBeNull();
  });

  it('says that the versions could not be read, and tries again', async () => {
    const page = await openPage();
    page.http
      .expectOne(`${CHECKLISTS}/c1/versions`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await render(page);
    await page.tab('catalog.checklists.versions');
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    page.http.expectOne(`${CHECKLISTS}/c1/versions`).flush(VERSIONS);
    await render(page);
    expect(page.el.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('opens an earlier version read-only, as it was', async () => {
    const page = await open('/catalog/checklists/c1/versions/1', MAINTAINER);
    page.http.expectOne(`${CHECKLISTS}/c1/versions/1`).flush({
      checklistId: 'c1',
      number: 1,
      isCurrent: false,
      isUsed: true,
      createdAt: '2026-12-01T00:00:00Z',
      nameAr: 'الاسم القديم',
      nameEn: 'Old name',
      descriptionAr: null,
      descriptionEn: null,
      discipline: named('slt'),
      masteryRule: { ...RULE, percent: 70 },
      sections: sectionsOf([waves]),
    });
    await render(page);
    expect(page.el.querySelector('h1')!.textContent).toContain('الاسم القديم');
    expect(page.el.textContent).toContain('catalog.objectives.masteryRule.percentText');
    expect(page.el.textContent).toContain('catalog.checklists.earlierNote');
    expect(read(page).map((s) => s.items.length)).toEqual([1]);
    expect(page.el.querySelector('form, a[href$="/edit"]')).toBeNull();
    expect(page.el.querySelector('a[href="/catalog/checklists/c1"]')).not.toBeNull();
  });

  it('lists the checklists of a discipline, with add for a maintainer only', async () => {
    const page = await open('/catalog/checklists', READER);
    const flush = async () => {
      const request = await page.requestTo(CHECKLISTS);
      request.flush({
        items: [listItem('c1', 'checklist', { attributes: { discipline: 'slt' } })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
      await answer(page);
      return request.request.params;
    };
    await flush();
    expect(page.el.querySelector('tbody tr')!.textContent).toContain('slt en');
    expect(page.el.querySelector('a[href="/catalog/checklists/new"]')).toBeNull();
    page.harness.fixture.debugElement
      .queryAll(By.css('app-definition-picker'))
      .find((p) => p.componentInstance.type() === 'catalog.discipline')!
      .componentInstance.onChange('slt');
    await render(page);
    expect((await flush()).get('discipline')).toBe('slt');
  });

  it.each(['new', 'c1/edit'])('does not open its form to a reader: %s', async (path) => {
    const { el } = await open(`/catalog/checklists/${path}`, READER);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('forbidden');
  });
});
