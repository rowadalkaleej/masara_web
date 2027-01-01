import { expectFocusOn, expectFocusWaitsOn, expectFocusNotNowOn } from '@shared/testing';
import { EducationalDiagnosis } from './data-access/models';
import { ParentAnswer, ParentItem, ParentItems } from './data-access/parent-item-models';
import { openDiagnosis } from './testing/open-diagnosis';
import { openSectionPage } from './testing/open-section';
import {
  API,
  diagnosis,
  motor,
  openSection,
  readOnly,
  sara,
  section,
  speech,
} from './testing/sections';

const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
const ITEMS = `${DIAGNOSIS}/parent-items`;
const T = 'diagnosis.parentItems';

const noura = { id: 'u9', fullName: 'نورة', fullNameEn: 'Noura' };
const answer: ParentAnswer = {
  rating: 5,
  value: null,
  answer: null,
  note: 'Only at home',
  answeredBy: noura,
  answeredAt: '2026-03-08T08:00:00Z',
};
const naming: ParentItem = {
  itemId: 'i1',
  sectionId: 'sec1',
  discipline: speech,
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  unit: null,
  isChosen: false,
  answer: null,
};
const attention: ParentItem = {
  ...naming,
  itemId: 'i2',
  nameAr: 'يركز',
  nameEn: 'Keeps attention',
  type: 'Quantity',
  unit: { ar: 'دقائق', en: 'minutes' },
};
const jumps: ParentItem = {
  ...naming,
  itemId: 'i3',
  sectionId: 'sec2',
  discipline: motor,
  nameAr: 'يقفز',
  nameEn: 'Jumps',
  type: 'YesNo',
};
/** Off, as a Supervisor reads it. */
const off: ParentItems = {
  isOn: false,
  canChoose: true,
  askedBy: null,
  askedAt: null,
  items: [naming, attention, jumps],
  version: 2,
};
const on: ParentItems = {
  ...off,
  isOn: true,
  askedBy: sara,
  askedAt: '2026-03-07T08:00:00Z',
  items: [{ ...naming, isChosen: true, answer }, attention, { ...jumps, isChosen: true }],
  version: 3,
};

async function open(items: ParentItems | null = off, given: EducationalDiagnosis = diagnosis) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
  opened.http.expectOne(DIAGNOSIS).flush(given);
  await opened.render();
  if (items) {
    opened.http.expectOne(ITEMS).flush(items);
    await opened.render();
  }
  const card = () => opened.el.querySelector<HTMLElement>('app-parent-items-card')!;
  const dialog = () => document.querySelector<HTMLElement>('app-choose-parent-items-dialog');
  const box = (name: string) =>
    [...dialog()!.querySelectorAll<HTMLElement>('mat-checkbox')]
      .find((b) => b.textContent!.includes(name))!
      .querySelector('input')!;
  return {
    ...opened,
    card,
    dialog,
    box,
    choose: async () => {
      opened.button(`${T}.choose`, card())!.click();
      await opened.render();
    },
    save: () => opened.button(`${T}.save`, dialog()!)!.click(),
    closed: async () => {
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await opened.render();
    },
    rows: () => [...card().querySelectorAll<HTMLElement>('.item')],
  };
}

describe('the parent items of an educational diagnosis', () => {
  it('are off until a Supervisor chooses some', async () => {
    const { card, button, rows } = await open();
    expect(card().textContent).toContain(`${T}.off`);
    expect(rows()).toHaveLength(0);
    expect(button(`${T}.turnOff`, card())).toBeUndefined();
  });

  it('are chosen from the items of the sections, grouped by section, which turns them on', async () => {
    const { http, card, dialog, box, choose, save, closed, render } = await open();
    await choose();
    expect([...dialog()!.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual([
      'النطق',
      'الحركة',
    ]);
    expect(dialog()!.querySelectorAll('mat-checkbox')).toHaveLength(3);
    box('يسمي الصور').click();
    box('يقفز').click();
    await render();
    save();
    const request = http.expectOne(ITEMS);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"2"');
    expect(request.request.body).toEqual({ itemIds: ['i1', 'i3'] });
    request.flush(on);
    await closed();
    expect(card().textContent).toContain(`${T}.on`);
    expect(card().textContent).toContain('سارة');
    expect(card().textContent).toContain('07/03/2026');
  });

  it('need at least one item, which the dialog says for as long as none is chosen', async () => {
    const { http, dialog, box, choose, save, render } = await open();
    await choose();
    expect(dialog()!.textContent).toContain('diagnosis.chooseOne');
    dialog()!.querySelector<HTMLElement>('button[matbutton=filled]')!.focus();
    save();
    http.expectNone(ITEMS);
    await render();
    expectFocusNotNowOn(`${T}.save`, 'diagnosis.chooseOne');
    box('يقفز').click();
    await render();
    expect(dialog()!.textContent).not.toContain('diagnosis.chooseOne');
  });

  it('start from what is chosen when a Supervisor changes them', async () => {
    const { http, box, choose, save, render } = await open(on);
    await choose();
    expect(box('يسمي الصور').checked).toBe(true);
    expect(box('يركز').checked).toBe(false);
    box('يسمي الصور').click();
    box('يركز').click();
    await render();
    save();
    expect(http.expectOne(ITEMS).request.body).toEqual({ itemIds: ['i2', 'i3'] });
  });

  it('are turned off by a Supervisor after saying that the answers stay on file', async () => {
    const { http, asked, confirms, card, button, render, rows } = await open(on);
    confirms.answer = false;
    button(`${T}.turnOff`, card())!.click();
    await render();
    http.expectNone(ITEMS);
    confirms.answer = true;
    button(`${T}.turnOff`, card())!.click();
    await render();
    expect(asked[0].messageKey).toBe(`${T}.confirmOff.message`);
    const request = http.expectOne(ITEMS);
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toEqual({ itemIds: [] });
    request.flush({ ...off, version: 4, items: [{ ...naming, answer }, attention, jumps] });
    await render();
    expect(card().textContent).toContain(`${T}.off`);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('Only at home');
  });

  it('give the focus to "Choose" once they are turned off', async () => {
    const { http, card, button, render } = await open(on);
    button(`${T}.turnOff`, card())!.focus();
    button(`${T}.turnOff`, card())!.click();
    await render();
    expectFocusWaitsOn(`${T}.turnOff`);
    http.expectOne(ITEMS).flush({ ...off, version: 4 });
    await render();
    expectFocusOn(`${T}.choose`);
  });

  it('show a reader what the guardian answered, for information only, and what is still open', async () => {
    const { card, rows } = await open({
      ...on,
      canChoose: false,
      items: [on.items[0], on.items[2]],
    });
    expect(card().querySelectorAll('button')).toHaveLength(0);
    expect(card().textContent).toContain(`${T}.informationOnly`);
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('يسمي الصور');
    expect(rows()[0].querySelector('app-item-answer')!.textContent).toContain('5');
    expect(rows()[0].textContent).toContain('Only at home');
    expect(rows()[0].textContent).toContain('نورة');
    expect(rows()[0].textContent).toContain('08/03/2026');
    expect(rows()[1].textContent).toContain(`${T}.noAnswerYet`);
  });

  /** `naming` left its section meanwhile. */
  const without: ParentItems = { ...on, version: 4, items: [attention, jumps] };

  it.each([
    ['common.concurrency_conflict', 409, `${T}.conflict`],
    [
      'diagnosis.parent_items.item_not_in_diagnosis',
      400,
      'diagnosis.errors.parent_items.item_not_in_diagnosis',
    ],
  ])(
    'keep what was ticked, without the items that are gone, and say so: %s',
    async (code, status, message) => {
      const { http, card, dialog, box, choose, save, closed, render } = await open();
      await choose();
      box('يسمي الصور').click();
      box('يركز').click();
      await render();
      save();
      http.expectOne(ITEMS).flush({ code }, { status, statusText: 'Refused' });
      await render();
      http.expectOne({ method: 'GET', url: ITEMS }).flush(without);
      await render();
      expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain(message);
      expect(dialog()!.textContent).not.toContain('يسمي الصور');
      expect(box('يركز').checked).toBe(true);
      expect(box('يقفز').checked).toBe(false);

      save();
      const again = http.expectOne(ITEMS);
      expect(again.request.headers.get('If-Match')).toBe('"4"');
      expect(again.request.body).toEqual({ itemIds: ['i2'] });
      again.flush({ ...without, version: 5, items: [{ ...attention, isChosen: true }, jumps] });
      await closed();
      expect(card().textContent).toContain('يركز');
    },
  );

  it('are on the card as they are now when a choice is given up after a conflict', async () => {
    const { http, card, dialog, box, button, choose, save, closed, render } = await open();
    await choose();
    box('يركز').click();
    await render();
    save();
    http
      .expectOne(ITEMS)
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await render();
    http.expectOne({ method: 'GET', url: ITEMS }).flush(on);
    await render();
    button('common.cancel', dialog()!)!.click();
    await closed();
    expect(card().textContent).toContain(`${T}.on`);
    expect(card().textContent).toContain('سارة');
  });

  it('are loaded again with the reason when they can no longer be chosen', async () => {
    const { http, card, box, choose, save, closed, render } = await open();
    await choose();
    box('يقفز').click();
    await render();
    save();
    http
      .expectOne(ITEMS)
      .flush({ code: 'diagnosis.parent_items.closed' }, { status: 409, statusText: 'Conflict' });
    await closed();
    http.expectOne(ITEMS).flush({ ...off, canChoose: false, items: [] });
    await render();
    expect(card().querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.parent_items.closed',
    );
  });

  describe('that are hidden from the guardian', () => {
    const NONE = `${T}.onButHidden`;
    const SECTION = `${T}.sectionHidden`;
    const hidden = { ...openSection, isHiddenFromGuardian: true };
    const second = { ...openSection, id: 'sec2', discipline: motor };

    it.each([
      ['a Supervisor', on],
      ['a reader', { ...on, canChoose: false }],
    ])('stay on, and %s sees which ones the guardian does not get', async (_, items) => {
      const { card } = await open(items, { ...diagnosis, sections: [hidden, second] });
      expect(card().textContent).toContain(`${T}.on`);
      expect(card().textContent).not.toContain(NONE);
      // 'sec1' is hidden, and 'sec2' is not.
      const notes = [...card().querySelectorAll('h3')].map((h) =>
        h.nextElementSibling!.textContent!.includes(SECTION),
      );
      expect(notes).toEqual([true, false]);
    });

    it.each([
      [
        'the whole diagnosis is',
        { ...diagnosis, isHiddenFromGuardian: true, sections: [openSection, second] },
      ],
      [
        'every section with a chosen item is',
        { ...diagnosis, sections: [hidden, { ...second, isHiddenFromGuardian: true }] },
      ],
    ])('are on without a question for the guardian when %s', async (_, given) => {
      const { card } = await open(on, given);
      expect(card().textContent).toContain(NONE);
    });

    it.each(['Approved', 'Cancelled'] as const)(
      'are finished once the diagnosis is %s',
      async (state) => {
        const { card } = await open(on, { ...diagnosis, state });
        expect(card().textContent).toContain(`${T}.finished`);
      },
    );

    it('say nothing of it when they are off, or when the diagnosis is closed', async () => {
      const { card } = await open(off, { ...diagnosis, isHiddenFromGuardian: true });
      expect(card().textContent).toContain(`${T}.off`);
      expect(card().textContent).not.toContain(NONE);
    });

    it('are loaded again after a section is hidden here, so that the next choice is no conflict', async () => {
      const { http, el, card, button, choose, box, save, render } = await open(on, {
        ...diagnosis,
        canHide: true,
        sections: [openSection, second],
      });
      button('diagnosis.visibility.hide', el.querySelector('app-sections-card .section')!)!.click();
      http
        .expectOne(`${API}/sections/sec1/guardian-visibility`)
        .flush(null, { status: 204, statusText: 'No Content' });
      await render();
      http.expectOne(ITEMS).flush({ ...on, version: 9 });
      await render();
      expect(card().textContent).toContain(SECTION);
      await choose();
      box('يركز').click();
      await render();
      save();
      expect(http.expectOne(ITEMS).request.headers.get('If-Match')).toBe('"9"');
    });
  });

  it('can be tried again when they could not be loaded', async () => {
    const { http, card, button, render } = await open(null);
    http.expectOne(ITEMS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry', card())!.click();
    http.expectOne(ITEMS).flush(off);
    await render();
    expect(card().textContent).toContain(`${T}.off`);
  });
});

describe("the guardian's answers on a diagnosis section", () => {
  it.each([
    ['whoever fills it', section],
    ['a reader', { ...section, ...readOnly }],
  ])("are beside the staff's answer, for information only: %s", async (_, given) => {
    const { http, items, render } = await openSectionPage(given);
    http.expectOne(ITEMS).flush({ ...on, canChoose: false, items: [on.items[0]] });
    await render();
    const [rated, other] = items();
    const theirs = rated.querySelector<HTMLElement>('app-parent-answer')!;
    expect(theirs.textContent).toContain(`${T}.answerOf`);
    expect(theirs.textContent).toContain(`${T}.informationOnly`);
    expect(theirs.querySelector('app-item-answer')!.textContent).toContain('5');
    expect(theirs.textContent).toContain('مساعدة جزئية');
    expect(theirs.textContent).toContain('Only at home');
    // The staff's own answer stays what it was.
    const own = given.canFill
      ? rated.querySelector('.meaning')!.textContent
      : rated.querySelector('.answer')!.textContent;
    expect(own).toContain('7');
    expect(other.querySelector('app-parent-answer')).toBeNull();
  });

  it('leave the section as it is when they cannot be read', async () => {
    const { http, el, items, render } = await openSectionPage();
    http.expectOne(ITEMS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(items()).toHaveLength(3);
    expect(el.querySelector('app-parent-answer')).toBeNull();
    expect(el.querySelector('[role=alert]')).toBeNull();
  });
});
