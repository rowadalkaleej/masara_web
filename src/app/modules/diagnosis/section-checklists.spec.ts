import { HttpTestingController } from '@angular/common/http/testing';
import { SectionDetails } from './data-access/section-models';
import { SECTION, openSectionPage as open, putSection as put } from './testing/open-section';
import {
  API,
  longChecklist,
  readOnly,
  section,
  speechChecklist,
  withChecklist,
} from './testing/sections';

const OPTIONS = `${SECTION}/checklist-options`;
const CHECKLISTS = `${SECTION}/checklists`;

const option = {
  checklistId: 'cl1',
  nameAr: 'تقييم النطق',
  nameEn: 'Speech assessment',
  versionNumber: 2,
  itemCount: 4,
};

/** What the page shows of the checklist: its sections, and the items under each. */
const outline = (el: HTMLElement) =>
  [...el.querySelectorAll('.checklist .area')].map((area) => ({
    name: area.querySelector('.area-name')!.textContent!.trim(),
    percentage: area.querySelector('.percentage')!.textContent!.trim(),
    items: [...area.querySelectorAll('.item .name')].map((i) => i.textContent!.trim()),
  }));

describe('adding a checklist to a section', () => {
  const dialog = () => document.querySelector<HTMLElement>('app-add-checklist-dialog')!;

  async function openOptions(answer: SectionDetails = section) {
    const opened = await open(answer);
    opened.button('diagnosis.sections.checklists.add')!.click();
    await opened.render();
    return opened;
  }

  it('is done by whoever fills it, without a permission, and keeps what was typed', async () => {
    const { http, el, field, button, render, write } = await open();
    await write('#section-needs', 'What I typed');
    button('diagnosis.sections.checklists.add')!.click();
    await render();
    http.expectOne(OPTIONS).flush([option]);
    await render();
    expect(dialog().textContent).toContain('تقييم النطق');
    button('diagnosis.sections.checklists.addOne', dialog())!.click();
    const request = http.expectOne(CHECKLISTS);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ checklistId: 'cl1' });
    request.flush({ ...withChecklist, version: 5 });
    await vi.waitFor(async () => {
      await render();
      expect(el.querySelector('.checklist')).toBeTruthy();
    });
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
  });

  it('is not offered to a reader', async () => {
    const { button } = await open({ ...withChecklist, ...readOnly });
    expect(button('diagnosis.sections.checklists.add')).toBeUndefined();
  });

  it('says when there is none to add', async () => {
    const { http, render } = await openOptions();
    http.expectOne(OPTIONS).flush([]);
    await render();
    expect(dialog().textContent).toContain('diagnosis.sections.checklists.noneToAdd');
  });

  it('can be tried again when the checklists could not be loaded', async () => {
    const { http, button, render } = await openOptions();
    http.expectOne(OPTIONS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry', dialog())!.click();
    http.expectOne(OPTIONS).flush([option]);
    await render();
    expect(dialog().textContent).toContain('تقييم النطق');
  });

  it('says why it was refused, and shows the section as it is now', async () => {
    const { http, el, alert, button, render, readAgain } = await openOptions();
    http.expectOne(OPTIONS).flush([option]);
    await render();
    button('diagnosis.sections.checklists.addOne', dialog())!.click();
    http
      .expectOne(CHECKLISTS)
      .flush(
        { code: 'diagnosis.sections.checklist_already_added' },
        { status: 409, statusText: 'Conflict' },
      );
    await readAgain({ ...withChecklist, version: 9 });
    expect(alert()).toContain('diagnosis.errors.sections.checklist_already_added');
    expect(el.querySelector('.checklist')).toBeTruthy();
  });
});

describe('an item on two checklists of a section', () => {
  const HINT = 'diagnosis.sections.checklists.onTwo';
  const [, item] = withChecklist.items;
  const second: SectionDetails = {
    ...withChecklist,
    // As the API answers: listed under the one added last, with a percentage in both.
    items: [{ ...item, checklistId: 'cl2' }],
    checklists: [
      { ...speechChecklist, sections: [{ ...speechChecklist.sections[0], percentage: 100 }] },
      {
        ...speechChecklist,
        checklistId: 'cl2',
        name: { ar: 'تقييم التواصل', en: 'Communication' },
        sections: [{ ...speechChecklist.sections[0], percentage: 100 }],
      },
    ],
  };

  it('is listed once and counts in the percentages of both, which the page says', async () => {
    const { el } = await open(second);
    expect(outline(el)).toEqual([
      { name: 'الاستماع', percentage: '100%', items: [] },
      { name: 'الاستماع', percentage: '100%', items: ['بند 1'] },
    ]);
    expect(el.textContent).toContain(HINT);
  });

  it('is not spoken of with one checklist', async () => {
    const { el } = await open(withChecklist);
    expect(el.textContent).not.toContain(HINT);
  });
});

describe('a checklist on a section', () => {
  it('shows its name, its version, and its items under its own sections in its order', async () => {
    const { el } = await open(withChecklist);
    const title = el.querySelector('.checklist h3')!.textContent;
    expect(title).toContain('تقييم النطق');
    expect(title).toContain('diagnosis.sections.checklists.version');
    expect(outline(el).map(({ name, items }) => [name, items])).toEqual([
      ['الاستماع', ['بند 1', 'بند 2']],
      ['التحدث', ['بند 3']],
    ]);
    // An item that no checklist brought stays under its skill area.
    const loose = [...el.querySelectorAll('app-section-items .area')].filter(
      (a) => !a.closest('.checklist'),
    );
    expect(loose.map((a) => a.querySelector('.item .name')!.textContent!.trim())).toEqual([
      'يسمي الصور',
    ]);
  });

  it('shows whole percentages, and "nothing to count" where there is none', async () => {
    const { el } = await open({ ...withChecklist, ...readOnly });
    expect(outline(el).map((s) => s.percentage)).toEqual([
      '67%',
      'diagnosis.sections.checklists.nothingToCount',
    ]);
    const areas = [...el.querySelectorAll('.skill-areas > div')].map((a) => [
      a.querySelector('dt')!.textContent!.trim(),
      a.querySelector('dd')!.textContent!.trim(),
    ]);
    expect(areas).toEqual([
      ['اللغة', '12%'],
      ['الصوت', 'diagnosis.sections.checklists.nothingToCount'],
    ]);
  });

  it('shows a percentage of zero as a number', async () => {
    const { el } = await open({
      ...withChecklist,
      skillAreas: [{ ...withChecklist.skillAreas[0], percentage: 0 }],
    });
    expect(el.querySelector('.skill-areas dd')!.textContent!.trim()).toBe('0%');
  });

  it('says after a change that the percentages are of the last save, and shows the new ones after a save', async () => {
    const { http, el, items, render, save } = await open(withChecklist);
    const OF_LAST_SAVE = 'diagnosis.sections.checklists.ofLastSave';
    expect(el.textContent).not.toContain(OF_LAST_SAVE);
    const second = items().find((i) => i.textContent!.includes('بند 2'))!;
    second.querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    await render();
    expect(el.textContent).toContain(OF_LAST_SAVE);
    expect(outline(el)[0].percentage).toBe('67%');

    await save();
    const saved = structuredClone(withChecklist);
    saved.items[2].answer = 'No';
    saved.checklists[0].sections[0].percentage = 50;
    http.expectOne(put).flush({ ...saved, version: 5 });
    await render();
    expect(outline(el)[0].percentage).toBe('50%');
    expect(el.textContent).not.toContain(OF_LAST_SAVE);
  });

  it('lets only whoever may edit items remove a single one', async () => {
    const { button } = await open(withChecklist);
    expect(button('diagnosis.sections.items.remove')).toBeUndefined();
  });
});

describe('items above the age of the student', () => {
  const ABOVE = 'diagnosis.sections.items.aboveAgeItems';
  const MARK = 'diagnosis.sections.items.aboveAge';

  it('are folded away, and marked when they are opened', async () => {
    const { items, button, render } = await open(withChecklist);
    const names = () => items().map((i) => i.querySelector('.name')!.textContent!.trim());
    const fold = button(ABOVE)!;
    expect(fold.textContent).toContain('(1)');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(names()).not.toContain('بند 4');

    fold.click();
    await render();
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(names()).toContain('بند 4');
    const marked = items().filter((i) => i.querySelector('app-tag')?.textContent!.includes(MARK));
    expect(marked.map((i) => i.querySelector('.name')!.textContent!.trim())).toEqual(['بند 4']);
  });

  it('can be answered', async () => {
    const { http, items, button, render, save } = await open(withChecklist);
    button(ABOVE)!.click();
    await render();
    items().at(-1)!.querySelectorAll<HTMLInputElement>('input[type=radio]')[0].click();
    await save();
    expect(http.expectOne(put).request.body.answers.at(-1)).toMatchObject({
      itemId: 'c4',
      answer: 'Yes',
    });
  });

  it('keep their answers when they are saved folded', async () => {
    const answered = structuredClone(withChecklist);
    answered.items[4].answer = 'No';
    const { http, save } = await open(answered);
    await save();
    expect(http.expectOne(put).request.body.answers.at(-1)).toMatchObject({ answer: 'No' });
  });

  it('open again when one of them stops the save, and the focus goes to what is missing', async () => {
    const { http, items, button, render, save } = await open(withChecklist);
    button(ABOVE)!.click();
    await render();
    items().at(-1)!.querySelectorAll<HTMLInputElement>('input[type=radio]')[2].click();
    await render();
    button(ABOVE)!.click();
    await render();
    expect(items()).toHaveLength(4);
    await save();
    await render();
    http.expectNone(put);
    expect(items()).toHaveLength(5);
    expect(items().at(-1)!.textContent).toContain('not_assessed_needs_note');
    expect(document.activeElement).toBe(items().at(-1)!.querySelector('textarea'));
  });

  it('can be opened by a reader', async () => {
    const { items, button, render } = await open({ ...withChecklist, ...readOnly });
    button(ABOVE)!.click();
    await render();
    expect(items()).toHaveLength(5);
  });
});

describe('filling a checklist of 100 items', () => {
  const press = (key: string, init: KeyboardEventInit = {}) =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
    );
  /** What the page asks the API and was not answered yet. Its icons are files, not the API. */
  const asked = (http: HttpTestingController) =>
    http.match((r) => r.url.startsWith(API)).map((r) => r.request.url);
  const radios = (item: HTMLElement) => [
    ...item.querySelectorAll<HTMLInputElement>('input[type=radio]'),
  ];

  it('asks the API nothing per item, and saves them all in one request', async () => {
    const { http, items, render, save } = await open(longChecklist);
    expect(items()).toHaveLength(100);
    // The guardian's answers come in one request for the whole diagnosis.
    expect(asked(http)).toEqual([`${API}/educational-diagnoses/e1/parent-items`]);
    items().forEach((item) => radios(item)[0].click());
    await render();
    expect(asked(http)).toEqual([]);
    await save();
    const { answers } = http.expectOne(put).request.body;
    expect(answers).toHaveLength(100);
    expect(answers.every((a: { answer: string }) => a.answer === 'Yes')).toBe(true);
    expect(asked(http)).toEqual([]);
  });

  it('takes one key per item: 1 is yes, 2 is no, and the focus goes on to the next item', async () => {
    const { http, items, render, save } = await open(longChecklist);
    radios(items()[0])[0].focus();
    for (let n = 0; n < 100; n++) press(n % 2 ? '2' : '1');
    await render();
    // The last item keeps the focus.
    expect(items().at(-1)!.contains(document.activeElement)).toBe(true);
    await save();
    const { answers } = http.expectOne(put).request.body;
    expect(answers.map((a: { answer: string }) => a.answer)).toEqual(
      Array.from({ length: 50 }, () => ['Yes', 'No']).flat(),
    );
  });

  it('goes to the note with 3, not assessed, and takes the digits of an Arabic keyboard', async () => {
    const { items, render } = await open(longChecklist);
    radios(items()[0])[0].focus();
    press('١');
    expect(items()[1].contains(document.activeElement)).toBe(true);
    press('٣');
    await render();
    expect(radios(items()[1])[2].checked).toBe(true);
    expect(document.activeElement).toBe(items()[1].querySelector('textarea'));
  });

  it('answers nothing by a key that is held down or belongs to a shortcut', async () => {
    const { items } = await open(longChecklist);
    radios(items()[0])[0].focus();
    press('1', { repeat: true });
    press('1', { ctrlKey: true });
    expect(items()[0].contains(document.activeElement)).toBe(true);
    expect(radios(items()[0]).some((r) => r.checked)).toBe(false);
  });
});
