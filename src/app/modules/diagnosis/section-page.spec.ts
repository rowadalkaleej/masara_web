import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NavBadgesService, SpecialEducationScope, SpecialEducationScopeService } from '@core';
import { expectFocusOn, expectFocusWaitsOn, expectFocusNotNowOn } from '@shared/testing';
import { SectionDetails } from './data-access/section-models';
import { openDiagnosis } from './testing/open-diagnosis';
import { SECTION, openSectionPage as open, putSection as put } from './testing/open-section';
import {
  API,
  choose,
  chooseFile,
  huda,
  language,
  mona,
  quantityItem,
  ratingItem,
  readOnly,
  sara,
  section,
  type,
  voice,
  yesNoItem,
} from './testing/sections';

const conflict = { status: 409, statusText: 'Conflict' };

describe('a diagnosis section, for a reader who may not fill it', () => {
  it('shows what was recorded, without a form or a button', async () => {
    const { el, items } = await open({
      ...section,
      ...readOnly,
      note: 'Ask the family',
      isNoteInternal: true,
      items: [ratingItem, { ...quantityItem, value: 9.5, note: 'Tired' }, yesNoItem],
    });
    expect(el.querySelector('h1')!.textContent).toContain('النطق');
    expect(el.textContent).toContain('منى');
    for (const text of ['Observed', 'Strong', 'Needed', 'Ask the family', 'Tired']) {
      expect(el.textContent).toContain(text);
    }
    expect(el.textContent).toContain('diagnosis.sections.note.internalTag');
    const tools = el.querySelector('app-section-tools')!.textContent!;
    expect(tools).toContain('اختبار ذكاء');
    expect(tools).toContain('01/03/2026');
    expect(tools).toContain('Total');
    expect(tools).toContain('85');
    expect(items()[0].textContent).toContain('7');
    expect(items()[0].textContent).toContain('مع التذكير');
    expect(el.querySelectorAll('.content form')).toHaveLength(0);
    expect(el.querySelectorAll('.content input, .content textarea')).toHaveLength(0);
    expect(el.querySelectorAll('.content button')).toHaveLength(0);
  });

  it('shows who signed it and when', async () => {
    const { el } = await open({
      ...section,
      ...readOnly,
      state: 'Signed',
      signedBy: sara,
      signedAt: '2026-03-09T08:00:00Z',
    });
    expect(el.textContent).toContain('diagnosis.sections.states.Signed');
    expect(el.textContent).toContain('diagnosis.sections.signedBy');
    expect(el.textContent).toContain('سارة');
    expect(el.textContent).toContain('09/03/2026');
  });

  it('says when the diagnosis is cancelled', async () => {
    const { el } = await open({ ...section, ...readOnly, diagnosisState: 'Cancelled' });
    expect(el.querySelector('.state-note')!.textContent).toContain(
      'diagnosis.educational.cancelledNote',
    );
  });

  it('shows nothing of it to someone the API refuses', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/sections/sec1');
    http
      .expectOne(SECTION)
      .flush({ code: 'diagnosis.sections.not_found' }, { status: 404, statusText: 'Not Found' });
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.sections.not_found',
    );
    expect(el.querySelector('.card')).toBeNull();
  });

  it('can be tried again when it could not be loaded', async () => {
    const { http, el, render, button } = await openDiagnosis('/diagnosis/sections/sec1');
    http.expectOne(SECTION).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    await render();
    http.expectOne(SECTION).flush({ ...section, ...readOnly });
    await render();
    expect(el.querySelector('app-section-items')).toBeTruthy();
  });
});

describe('filling a diagnosis section', () => {
  it('groups the skill items by skill area', async () => {
    const { el } = await open();
    const areas = [...el.querySelectorAll('app-section-items .area')].map((a) => [
      a.querySelector('h3')!.textContent!.trim(),
      a.querySelectorAll('.item').length,
    ]);
    expect(areas).toEqual([
      [language.nameAr, 2],
      [voice.nameAr, 1],
    ]);
  });

  it('answers a rating item from 0 to 10 and shows what the number means', async () => {
    const { items, render } = await open();
    const [rating] = items();
    const numbers = [...rating.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(numbers).toHaveLength(11);
    expect(rating.querySelector('.meaning')!.textContent).toContain('مع التذكير');

    numbers[10].click();
    await render();
    expect(rating.querySelector('.meaning')!.textContent).toContain('مستقل');
    numbers[0].click();
    await render();
    expect(rating.querySelector('.meaning')!.textContent).toContain('لا يظهر');
  });

  it('shows the unit, target and direction of a quantity item', async () => {
    const { items } = await open();
    const quantity = items().find((i) => i.textContent!.includes('يركز'))!;
    expect(quantity.querySelector('input[type=number]')).toBeTruthy();
    expect(quantity.textContent).toContain('دقائق');
    expect(quantity.textContent).toContain('15');
    expect(quantity.textContent).toContain('diagnosis.sections.items.directions.HigherIsBetter');
  });

  it('answers a yes or no item with yes, no or not assessed, and nothing else', async () => {
    const { http, items, render, save } = await open();
    const yesNo = items().find((i) => i.textContent!.includes('يلتفت لاسمه'))!;
    const answers = [...yesNo.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(answers.map((a) => a.parentElement!.textContent!.trim())).toEqual([
      'diagnosis.sections.items.answers.Yes',
      'diagnosis.sections.items.answers.No',
      'diagnosis.sections.items.answers.NotAssessed',
    ]);
    answers[1].click();
    await render();
    await save();
    expect(http.expectOne(put).request.body.answers[2]).toEqual({
      itemId: 'i3',
      rating: null,
      value: null,
      answer: 'No',
      note: null,
      isNoteInternal: false,
    });
  });

  it('asks for a note at an item that is not assessed, and saves it with one only', async () => {
    const { http, items, render, save } = await open();
    const yesNo = items().find((i) => i.textContent!.includes('يلتفت لاسمه'))!;
    const NEEDS_NOTE = 'diagnosis.errors.sections.not_assessed_needs_note';
    yesNo.querySelectorAll<HTMLInputElement>('input[type=radio]')[2].click();
    await render();
    expect(yesNo.textContent).toContain(NEEDS_NOTE);
    type(yesNo.querySelector('textarea')!, '  ');
    await save();
    http.expectNone(put);

    type(yesNo.querySelector('textarea')!, 'Was ill');
    await render();
    expect(yesNo.textContent).not.toContain(NEEDS_NOTE);
    await save();
    expect(http.expectOne(put).request.body.answers[2]).toMatchObject({
      answer: 'NotAssessed',
      note: 'Was ill',
    });
  });

  it('needs no note any more once the item is answered or its answer is taken away', async () => {
    const { http, items, button, render, save } = await open({
      ...section,
      items: [{ ...yesNoItem, answer: 'NotAssessed', note: 'Was ill' }],
    });
    const [yesNo] = items();
    type(yesNo.querySelector('textarea')!, '');
    await render();
    expect(yesNo.textContent).toContain('not_assessed_needs_note');
    yesNo.querySelectorAll<HTMLInputElement>('input[type=radio]')[0].click();
    await render();
    expect(yesNo.textContent).not.toContain('not_assessed_needs_note');
    button('diagnosis.sections.items.clear', yesNo)!.click();
    await save();
    expect(http.expectOne(put).request.body.answers[0]).toMatchObject({ answer: null, note: null });
  });

  it('shows the answer of a yes or no item, and why it was not assessed, to a reader', async () => {
    const { items } = await open({
      ...section,
      ...readOnly,
      items: [
        { ...yesNoItem, answer: 'Yes' },
        { ...yesNoItem, id: 'i4', answer: 'NotAssessed', note: 'Was ill' },
      ],
    });
    expect(items()[0].textContent).toContain('diagnosis.sections.items.answers.Yes');
    expect(items()[1].textContent).toContain('diagnosis.sections.items.answers.NotAssessed');
    expect(items()[1].textContent).toContain('Was ill');
  });

  it('saves the whole form with one button, with its version', async () => {
    const { http, el, items, field, button, render, write, save } = await open();
    await write('#section-observations', ' Watches faces ');
    await write('#section-strengths', '');
    await write('#section-needs', 'Shorter tasks');
    await write('#section-note', 'Call the family');
    field('app-note-fields input[type=checkbox]').click();
    items()[0].querySelectorAll<HTMLInputElement>('input[type=radio]')[4].click();
    const quantity = items().find((i) => i.textContent!.includes('يركز'))!;
    type(quantity.querySelector('input')!, '12.5');
    button('diagnosis.sections.note.add', quantity)!.click();
    await render();
    type(quantity.querySelector('textarea')!, 'Only in the morning');
    quantity.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();

    button('diagnosis.sections.tools.addTool')!.click();
    await render();
    const [, added] = el.querySelectorAll<HTMLElement>('app-section-tools .tool');
    await choose(added.querySelector('mat-select')!, 'تخطيط سمع', render);
    type(added.querySelector('app-date-field input')!, '2026-03-02');
    button('diagnosis.sections.tools.addScore', added)!.click();
    await render();
    const texts = [...added.querySelectorAll<HTMLInputElement>('.score input')];
    ['Right ear', '40 dB', 'Left ear', '35 dB'].forEach((text, i) => type(texts[i], text));

    await save();
    const request = http.expectOne(put);
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({
      observations: 'Watches faces',
      strengths: null,
      needs: 'Shorter tasks',
      note: 'Call the family',
      isNoteInternal: true,
      tools: [
        { toolId: 't1', appliedOn: '2026-03-01', scores: [{ name: 'Total', value: '85' }] },
        {
          toolId: 't2',
          appliedOn: '2026-03-02',
          scores: [
            { name: 'Right ear', value: '40 dB' },
            { name: 'Left ear', value: '35 dB' },
          ],
        },
      ],
      answers: [
        { itemId: 'i1', rating: 4, value: null, answer: null, note: null, isNoteInternal: false },
        {
          itemId: 'i2',
          rating: null,
          value: 12.5,
          answer: null,
          note: 'Only in the morning',
          isNoteInternal: true,
        },
        {
          itemId: 'i3',
          rating: null,
          value: null,
          answer: null,
          note: null,
          isNoteInternal: false,
        },
      ],
    });
    request.flush({ ...section, observations: 'Watches faces', version: 5 });
    await render();
    expect(field<HTMLTextAreaElement>('#section-observations').value).toBe('Watches faces');

    // The next save goes with the new version.
    await write('#section-needs', 'Pictures');
    await save();
    expect(http.expectOne(put).request.headers.get('If-Match')).toBe('"5"');
  });

  it('keeps the focus on "Save" while it waits, sends once, and can be saved again after a failure', async () => {
    const { http, field, render, write } = await open();
    await write('#section-needs', 'Shorter tasks');
    const save = field<HTMLButtonElement>('button[type=submit]');
    save.focus();
    save.click();
    await render();
    expectFocusWaitsOn('common.save');
    save.click();
    http.expectOne(put).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(document.activeElement).toBe(save);
    save.click();
    http.expectOne(put);
  });

  it('says that the guardian never sees an internal note', async () => {
    const { el } = await open();
    expect(el.querySelector('app-note-fields')!.textContent).toContain(
      'diagnosis.sections.note.internalHint',
    );
  });

  it('takes the answer of a rating item away again', async () => {
    const { http, items, button, save } = await open();
    button('diagnosis.sections.items.clear', items()[0])!.click();
    await save();
    expect(http.expectOne(put).request.body.answers[0].rating).toBeNull();
  });

  it('does not save a tool without its date or a score, nor one applied in the future', async () => {
    const { http, el, button, render, save } = await open();
    button('diagnosis.sections.tools.addTool')!.click();
    await save();
    http.expectNone(put);
    expect(el.textContent).toContain('validation.required');

    const [, added] = el.querySelectorAll<HTMLElement>('app-section-tools .tool');
    type(added.querySelector('app-date-field input')!, '2999-01-01');
    await render();
    expect(added.textContent).toContain('diagnosis.errors.future_date');
    button('diagnosis.sections.tools.removeTool', added)!.click();
    await save();
    expect(http.expectOne(put).request.body.tools).toHaveLength(1);
  });

  it('gives the focus of a removed score to the next one of its tool, and of the last but one to "Add"', async () => {
    const { el, button, render } = await open();
    button('diagnosis.sections.tools.addTool')!.click();
    button('diagnosis.sections.tools.addTool')!.click();
    await render();
    const [first, , third] = el.querySelectorAll<HTMLElement>('app-section-tools .tool');
    for (const tool of [first, first, third]) {
      button('diagnosis.sections.tools.addScore', tool)!.click();
    }
    await render();
    const REMOVE = 'diagnosis.sections.tools.removeScore';
    const press = async () => {
      const remove = button(REMOVE, first)!;
      remove.focus();
      remove.click();
      await render();
    };
    await press();
    expect(document.activeElement).toBe(button(REMOVE, first));
    // One score has to stay, so nothing here removes it. The scores of the other tool are not next.
    await press();
    expect(button(REMOVE, first)).toBeUndefined();
    expect(document.activeElement).toBe(button('diagnosis.sections.tools.addScore', first));
  });

  it('gives the focus of a removed tool to the next one, and after the last one to "Add"', async () => {
    const { button, render } = await open();
    button('diagnosis.sections.tools.addTool')!.click();
    await render();
    const REMOVE = 'diagnosis.sections.tools.removeTool';
    const press = async () => {
      const remove = button(REMOVE)!;
      remove.focus();
      remove.click();
      await render();
    };
    await press();
    expect(document.activeElement).toBe(button(REMOVE));
    await press();
    expect(document.activeElement).toBe(button('diagnosis.sections.tools.addTool'));
  });

  it('puts what the API refused on its field', async () => {
    const { http, items, el, button, render, save } = await open();
    const quantity = items().find((i) => i.textContent!.includes('يركز'))!;
    type(quantity.querySelector('input')!, '3');
    button('diagnosis.sections.note.add', quantity)!.click();
    await save();
    http.expectOne(put).flush(
      {
        code: 'validation.failed',
        errors: [
          { field: 'answers[1].note', code: 'validation.too_long' },
          { field: 'tools[0].scores[0].value', code: 'validation.required' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await render();
    expect(quantity.textContent).toContain('validation.too_long');
    expect(el.querySelector('.score')!.textContent).toContain('validation.required');
    // What the API refused does not stand in the way of the next save.
    await save();
    http.expectOne(put);
  });

  it('warns before leaving with unsaved changes only', async () => {
    const { asked, confirms, write } = await open();
    const router = TestBed.inject(Router);
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    await write('#section-needs', 'Pictures');
    expect(closing()).toBe(true);
    confirms.answer = false;
    await router.navigateByUrl('/diagnosis/my-students');
    expect(router.url).toBe('/diagnosis/sections/sec1');
    expect(asked[0].titleKey).toBe('common.unsavedTitle');
    confirms.answer = true;
    await router.navigateByUrl('/diagnosis/my-students');
    expect(router.url).toBe('/diagnosis/my-students');
  });

  it('is left at once after a save', async () => {
    const { http, asked, write, save, render } = await open();
    await write('#section-needs', 'Pictures');
    await save();
    http.expectOne(put).flush({ ...section, needs: 'Pictures', version: 5 });
    await render();
    await TestBed.inject(Router).navigateByUrl('/diagnosis/my-students');
    expect(asked).toEqual([]);
  });

  it('keeps what was typed on a conflict, says what happened, and saves on the next try', async () => {
    const { http, alert, field, write, save, readAgain } = await open();
    await write('#section-needs', 'What I typed');
    await save();
    http.expectOne(put).flush({ code: 'common.concurrency_conflict' }, conflict);
    await readAgain({ ...section, needs: 'Theirs', strengths: 'Also theirs', version: 9 });
    expect(alert()).toContain('diagnosis.sections.conflict');
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
    // What was not touched here is not written over with an old text.
    expect(field<HTMLTextAreaElement>('#section-strengths').value).toBe('Also theirs');

    await save();
    const request = http.expectOne(put);
    expect(request.request.headers.get('If-Match')).toBe('"9"');
    expect(request.request.body).toMatchObject({
      needs: 'What I typed',
      strengths: 'Also theirs',
    });
  });

  it('names the items that are gone with an answer that was not saved', async () => {
    const { http, el, items, render, write, save, readAgain } = await open();
    items()[0].querySelectorAll<HTMLInputElement>('input[type=radio]')[3].click();
    await render();
    await write('#section-needs', 'What I typed');
    await save();
    http.expectOne(put).flush({ code: 'common.concurrency_conflict' }, conflict);
    const [first, second, ...rest] = section.items;
    await readAgain({ ...section, items: rest, version: 9 });
    const gone = () => el.querySelector('.gone');
    expect(gone()!.textContent).toContain('diagnosis.sections.notKept');
    expect(gone()!.textContent).toContain(first.nameAr);
    expect(gone()!.textContent).not.toContain(second.nameAr);

    await save();
    http.expectOne(put).flush({ ...section, items: rest, version: 10 });
    await render();
    expect(gone()).toBeNull();
  });

  it('keeps what was typed in sight when the section was signed meanwhile', async () => {
    const { http, el, alert, field, button, render, write, save, readAgain } = await open();
    await write('#section-needs', 'What I typed');
    await save();
    http.expectOne(put).flush({ code: 'diagnosis.sections.signed' }, conflict);
    await readAgain({ ...section, ...readOnly, state: 'Signed', signedBy: sara, version: 9 });
    expect(alert()).toContain('diagnosis.errors.sections.signed');
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
    expect(el.querySelector('button[type=submit]')).toBeNull();

    button('diagnosis.sections.showLatest')!.click();
    await render();
    expect(el.querySelector('textarea')).toBeNull();
    expect(el.textContent).toContain('Needed');
  });

  it('lets a wrong answer be corrected without loading anything again', async () => {
    const { http, alert, write, save, render } = await open();
    await write('#section-needs', 'x');
    await save();
    http
      .expectOne(put)
      .flush(
        { code: 'diagnosis.sections.tool_not_offered' },
        { status: 400, statusText: 'Bad Request' },
      );
    await render();
    expect(alert()).toContain('diagnosis.errors.sections.tool_not_offered');
    http.expectNone(SECTION);
  });
});

describe('the item list of a section', () => {
  const editor = { ...section, canEditItems: true };
  const OPTIONS = `${SECTION}/item-options`;

  it('is changed only by whoever may edit items', async () => {
    const { button } = await open();
    expect(button('diagnosis.sections.items.add')).toBeUndefined();
    expect(button('diagnosis.sections.items.remove')).toBeUndefined();
  });

  it('takes items that the catalog offers, and keeps what was typed', async () => {
    const { http, items, field, button, render, write } = await open(editor);
    await write('#section-needs', 'What I typed');
    button('diagnosis.sections.items.add')!.click();
    await render();
    http.expectOne(OPTIONS).flush([
      { skillItemId: 'k8', nameAr: 'يقلد', nameEn: 'Imitates', type: 'Rating', skillArea: voice },
      { skillItemId: 'k9', nameAr: 'يشير', nameEn: 'Points', type: 'YesNo', skillArea: language },
    ]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-add-items-dialog')!;
    expect(dialog.textContent).toContain('يقلد');
    dialog.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[0].click();
    await render();
    button('diagnosis.sections.items.addChosen', dialog)!.click();
    const request = http.expectOne(`${SECTION}/items`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ skillItemIds: ['k8'] });
    request.flush({
      ...editor,
      items: [...section.items, { ...ratingItem, id: 'i8', nameAr: 'يقلد', rating: null }],
      version: 5,
    });
    await vi.waitFor(async () => {
      await render();
      expect(items()).toHaveLength(4);
    });
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
  });

  it('says to choose at least one item for as long as none is chosen', async () => {
    const { http, button, render } = await open(editor);
    button('diagnosis.sections.items.add')!.click();
    await render();
    http
      .expectOne(OPTIONS)
      .flush([
        { skillItemId: 'k8', nameAr: 'يقلد', nameEn: 'Imitates', type: 'Rating', skillArea: voice },
      ]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-add-items-dialog')!;
    expect(dialog.textContent).toContain('diagnosis.chooseOne');
    const add = button('diagnosis.sections.items.addChosen', dialog)!;
    add.focus();
    add.click();
    http.expectNone(`${SECTION}/items`);
    await render();
    expectFocusNotNowOn('diagnosis.sections.items.addChosen', 'diagnosis.chooseOne');
    dialog.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await render();
    expect(dialog.textContent).not.toContain('diagnosis.chooseOne');

    add.focus();
    add.click();
    await render();
    expectFocusWaitsOn('diagnosis.sections.items.addChosen');
    add.click();
    http.expectOne(`${SECTION}/items`);
  });

  it('loses an item after a confirmation that names it', async () => {
    const { http, items, button, render, asked, confirms } = await open(editor);
    confirms.answer = false;
    button('diagnosis.sections.items.remove', items()[0])!.click();
    await render();
    http.expectNone(`${SECTION}/items/i1/remove`);
    confirms.answer = true;
    button('diagnosis.sections.items.remove', items()[0])!.click();
    await render();
    expect(asked[1]).toMatchObject({ params: { name: 'يسمي الصور' }, danger: true });
    const request = http.expectOne(`${SECTION}/items/i1/remove`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    request.flush({ ...editor, items: [quantityItem, yesNoItem], version: 5 });
    await render();
    expect(items()).toHaveLength(2);
  });

  it('gives the focus of a removed item to the next one, also in another area or unfolded above the age, and of the last one to "Add"', async () => {
    const above = { ...quantityItem, id: 'i4', nameAr: 'يحكي قصة', isAboveAge: true };
    let latest = { ...editor, items: [ratingItem, yesNoItem, quantityItem, above] };
    const { http, items, button, render } = await open(latest);
    const REMOVE = 'diagnosis.sections.items.remove';
    const remove = async (name: string) => {
      const row = items().find((i) => i.textContent!.includes(name))!;
      const { id } = latest.items.find(({ nameAr }) => nameAr === name)!;
      button(REMOVE, row)!.focus();
      button(REMOVE, row)!.click();
      await render();
      expectFocusWaitsOn(REMOVE);
      const left = latest.items.filter((i) => i.id !== id);
      latest = { ...latest, items: left, version: latest.version + 1 };
      http.expectOne(`${SECTION}/items/${id}/remove`).flush(latest);
      await render();
    };
    button('diagnosis.sections.items.aboveAgeItems')!.click();
    await render();
    await remove('يسمي الصور');
    expectFocusOn('يلتفت لاسمه');
    // The only one that was left in its area.
    await remove('يلتفت لاسمه');
    expectFocusOn('يركز');
    await remove('يركز');
    expectFocusOn('يحكي قصة');
    await remove('يحكي قصة');
    expect(document.activeElement).toBe(button('diagnosis.sections.items.add'));
  });

  it('says why when an item could not be removed, and shows the latest', async () => {
    const { http, items, button, render, alert, readAgain } = await open(editor);
    button('diagnosis.sections.items.remove', items()[0])!.click();
    await render();
    http
      .expectOne(`${SECTION}/items/i1/remove`)
      .flush(
        { code: 'diagnosis.sections.items_permission' },
        { status: 403, statusText: 'Forbidden' },
      );
    await readAgain(section);
    expect(alert()).toContain('diagnosis.errors.sections.items_permission');
    expect(button('diagnosis.sections.items.add')).toBeUndefined();
  });

  it('says so when the item had already left the section, and keeps what was typed', async () => {
    const { http, items, button, field, write, render, alert, readAgain } = await open(editor);
    await write('#section-needs', 'What I typed');
    button('diagnosis.sections.items.remove', items()[0])!.click();
    await render();
    http
      .expectOne(`${SECTION}/items/i1/remove`)
      .flush(
        { code: 'diagnosis.sections.item_not_on_section' },
        { status: 404, statusText: 'Not Found' },
      );
    await readAgain({ ...editor, items: [quantityItem, yesNoItem], version: 5 });
    expect(alert()).toContain('diagnosis.errors.sections.item_not_on_section');
    expect(items()).toHaveLength(2);
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
  });
});

describe('signing a section', () => {
  const SIGN = `${SECTION}/sign`;
  const dialog = () => document.querySelector<HTMLElement>('app-sign-section-dialog');

  it('says how many items have no answer, then shows who signed and nothing to edit', async () => {
    const { http, el, button, render } = await open();
    const refreshed = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    button('diagnosis.sections.sign.action')!.click();
    await render();
    http.expectNone(put);
    expect(dialog()!.querySelector('.unanswered')!.getAttribute('data-count')).toBe('2');
    expect(dialog()!.textContent).toContain('diagnosis.sections.sign.final');
    button('diagnosis.sections.sign.action', dialog()!)!.click();
    const request = http.expectOne(SIGN);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    request.flush({
      ...section,
      ...readOnly,
      state: 'Signed',
      signedBy: sara,
      signedAt: '2026-03-09T08:00:00Z',
      version: 5,
    });
    await vi.waitFor(async () => {
      await render();
      expect(el.textContent).toContain('diagnosis.sections.signedBy');
    });
    expect(el.querySelectorAll('.content form, .content textarea')).toHaveLength(0);
    expect(button('diagnosis.sections.sign.action')).toBeUndefined();
    // It is not work of theirs any more.
    expect(refreshed).toHaveBeenCalledWith(true);
  });

  it('does not hold up a section with items that are not assessed: they are not without an answer', async () => {
    const { http, button, render } = await open({
      ...section,
      items: [{ ...yesNoItem, answer: 'NotAssessed', note: 'Was ill' }],
    });
    button('diagnosis.sections.sign.action')!.click();
    await render();
    expect(dialog()!.querySelector('.unanswered')).toBeNull();
    button('diagnosis.sections.sign.action', dialog()!)!.click();
    http.expectOne(SIGN);
  });

  it('saves first when there are unsaved changes', async () => {
    const { http, button, render, write } = await open();
    await write('#section-needs', 'Pictures');
    button('diagnosis.sections.sign.action')!.click();
    await render();
    expect(dialog()).toBeNull();
    http.expectOne(put).flush({ ...section, needs: 'Pictures', version: 5 });
    await render();
    button('diagnosis.sections.sign.action', dialog()!)!.click();
    expect(http.expectOne(SIGN).request.headers.get('If-Match')).toBe('"5"');
  });

  it('does not go on to sign when the save was refused', async () => {
    const { http, button, render, write } = await open();
    await write('#section-needs', 'Pictures');
    button('diagnosis.sections.sign.action')!.click();
    await render();
    http.expectOne(put).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(dialog()).toBeNull();
    http.expectNone(SIGN);
  });

  it('shows the latest when someone else changed the section before it was signed', async () => {
    const { http, alert, button, render, readAgain } = await open();
    button('diagnosis.sections.sign.action')!.click();
    await render();
    button('diagnosis.sections.sign.action', dialog()!)!.click();
    http.expectOne(SIGN).flush({ code: 'common.concurrency_conflict' }, conflict);
    await readAgain({ ...section, version: 9 });
    expect(alert()).toContain('concurrency_conflict');
  });
});

describe('returning a section', () => {
  const RETURN = `${SECTION}/return`;
  const signed: SectionDetails = {
    ...section,
    ...readOnly,
    state: 'Signed',
    signedBy: sara,
    signedAt: '2026-03-09T08:00:00Z',
    canReturn: true,
  };

  it('needs a reason, which its author reads at the top of the reopened section', async () => {
    const { http, el, button, render } = await open(signed);
    button('diagnosis.sections.return.action')!.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reason-dialog')!;
    const submit = () => dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    submit();
    await render();
    http.expectNone(RETURN);
    expect(dialog.textContent).toContain('validation.required');

    type(dialog.querySelector('textarea')!, ' Add the hearing level ');
    submit();
    const request = http.expectOne(RETURN);
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ reason: 'Add the hearing level' });
    request.flush({
      ...section,
      state: 'Returned',
      returnReason: 'Add the hearing level',
      returnedBy: sara,
      returnedAt: '2026-03-10T08:00:00Z',
      version: 5,
    });
    await vi.waitFor(async () => {
      await render();
      expect(el.querySelector('.returned')!.textContent).toContain('Add the hearing level');
    });
    expect(el.querySelector('.returned')!.textContent).toContain('سارة');
    expect(
      el.querySelector('.returned')!.compareDocumentPosition(el.querySelector('.card')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(el.querySelector('#section-observations')).toBeTruthy();
  });

  it('keeps the focus on the button of the reason while it waits and after a failure', async () => {
    const { http, button, render } = await open(signed);
    button('diagnosis.sections.return.action')!.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reason-dialog')!;
    type(dialog.querySelector('textarea')!, 'Add the hearing level');
    const send = dialog.querySelector<HTMLButtonElement>('button[type=submit]')!;
    send.focus();
    send.click();
    await render();
    expectFocusWaitsOn('diagnosis.sections.return.action');
    send.click();
    // "Back" waits too: the page would not learn what was sent.
    button('diagnosis.sections.back', dialog)!.click();
    await render();
    http.expectOne(RETURN).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(document.activeElement).toBe(send);
    send.click();
    http.expectOne(RETURN);
  });

  it('is not offered to anyone the API does not let return it', async () => {
    const { button } = await open({ ...signed, canReturn: false });
    expect(button('diagnosis.sections.return.action')).toBeUndefined();
  });
});

describe('a section from the report of an outside centre', () => {
  const REPORT = `${SECTION}/outside-report`;
  const report = {
    centreName: 'Hope Centre',
    fileName: 'report.pdf',
    contentType: 'application/pdf',
    sizeBytes: 10,
    addedBy: sara,
    addedAt: '2026-03-07T08:00:00Z',
  };
  const supervisor = { ...section, canCompleteFromOutsideReport: true };

  it('needs the name of the centre and the file', async () => {
    const { http, el, button, render } = await open(supervisor);
    button('diagnosis.sections.outside.complete')!.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-outside-report-dialog')!;
    const submit = async () => {
      dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await render();
    };
    await submit();
    http.expectNone(REPORT);
    expect(dialog.textContent!.split('validation.required')).toHaveLength(3);

    type(dialog.querySelector('#outside-centre')!, ' Hope Centre ');
    const picker = dialog.querySelector<HTMLInputElement>('#outside-file')!;
    chooseFile(picker, new File(['x'], 'report.txt', { type: 'text/plain' }));
    await submit();
    http.expectNone(REPORT);
    expect(dialog.textContent).toContain('diagnosis.errors.consent.file_type');

    chooseFile(picker, new File(['x'], 'report.pdf', { type: 'application/pdf' }));
    await submit();
    const request = http.expectOne(REPORT);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    const body = request.request.body as FormData;
    expect(body.get('centreName')).toBe('Hope Centre');
    expect((body.get('file') as File).name).toBe('report.pdf');
    request.flush({ ...supervisor, outsideReport: report, version: 5 });
    await vi.waitFor(async () => {
      await render();
      expect(el.querySelector('app-outside-report-card')!.textContent).toContain('Hope Centre');
    });
  });

  it('keeps its file when only the name of the centre is corrected', async () => {
    const { http, button, render } = await open({ ...supervisor, outsideReport: report });
    button('diagnosis.sections.outside.change')!.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-outside-report-dialog')!;
    const centre = dialog.querySelector<HTMLInputElement>('#outside-centre')!;
    expect(centre.value).toBe('Hope Centre');
    type(centre, 'New Hope Centre');
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const body = http.expectOne(REPORT).request.body as FormData;
    expect(body.get('centreName')).toBe('New Hope Centre');
    expect(body.has('file')).toBe(false);
  });

  it('opens its file for whoever may', async () => {
    const { http, button } = await open({ ...section, ...readOnly, outsideReport: report });
    button('report.pdf')!.click();
    expect(http.expectOne(`${REPORT}/file`).request.method).toBe('GET');
  });

  it('names the centre but no file, to someone who may not open it', async () => {
    const { el, button } = await open({
      ...section,
      ...readOnly,
      canOpenOutsideReport: false,
      outsideReport: { ...report, fileName: null, sizeBytes: null },
    });
    expect(el.textContent).toContain(report.centreName);
    expect(el.textContent).not.toContain('diagnosis.sections.outside.file');
    expect(button('diagnosis.sections.outside.change')).toBeUndefined();
  });

  describe('who opened it', () => {
    const OPENINGS = `${REPORT}/openings`;
    const SHOW = 'common.files.openings.show';
    const branch = (id: string) => ({ id, code: id, nameAr: id, nameEn: id, isActive: true });
    /** Approved, so that no button of a Supervisor is left on the section itself. */
    const approved: SectionDetails = {
      ...section,
      ...readOnly,
      diagnosisState: 'Approved',
      state: 'Signed',
      outsideReport: report,
    };

    async function openAs(scope: SpecialEducationScope) {
      const opened = await open(approved);
      const known = TestBed.inject(SpecialEducationScopeService).ensure();
      opened.http.expectOne('/api/v1/identity/me/special-education-scope').flush(scope);
      await known;
      await opened.render();
      return opened;
    }

    it.each([
      [
        'a Supervisor of the branch',
        { isHeadSupervisor: false, supervisorBranches: [branch('b1')] },
      ],
      ['the Head Supervisor', { isHeadSupervisor: true, supervisorBranches: [] }],
    ])('is shown to %s, with when, the newest first', async (_, scope) => {
      const { http, button, render } = await openAs(scope);
      button(SHOW)!.click();
      await render();
      const dialog = document.querySelector('app-file-openings-dialog')!;
      http.expectOne({ method: 'GET', url: OPENINGS }).flush([
        { openedBy: mona, openedAt: '2026-03-09T08:00:00Z' },
        { openedBy: sara, openedAt: '2026-03-08T08:00:00Z' },
      ]);
      await render();
      const shown = [...dialog.querySelectorAll('li')].map((li) => li.textContent!);
      expect(shown).toHaveLength(2);
      expect(shown[0]).toContain('منى');
      expect(shown[0]).toContain('09/03/2026 11:00');
      expect(shown[1]).toContain('سارة');
      expect(dialog.textContent).toContain('report.pdf');
      expect(dialog.textContent).toContain('diagnosis.sections.outside.openingsOfReplaced');
    });

    it('is not offered to someone who opens the report without being a Supervisor of the branch', async () => {
      const { button } = await openAs({
        isHeadSupervisor: false,
        supervisorBranches: [branch('b2')],
      });
      expect(button('report.pdf')).toBeTruthy();
      expect(button(SHOW)).toBeUndefined();
    });
  });

  it('is not mentioned on another section', async () => {
    const { el } = await open();
    expect(el.querySelector('app-outside-report-card')).toBeNull();
  });
});

describe('reassigning from the section page', () => {
  it('shows who fills it now, and keeps what was typed', async () => {
    const { http, el, field, button, render, requestTo, write } = await open({
      ...section,
      canAssign: true,
    });
    await write('#section-needs', 'What I typed');
    button('diagnosis.sections.give.reassign')!.click();
    await render();
    http.expectOne(SECTION).flush({ ...section, canAssign: true });
    (await requestTo(`${API}/educational-diagnoses/e1/assignees`)).flush([huda]);
    await render();
    button(
      'diagnosis.sections.give.one',
      document.querySelector('app-reassign-section-dialog')!,
    )!.click();
    http
      .expectOne(`${SECTION}/assignee`)
      .flush({ ...section, canAssign: true, assignee: huda.user, version: 5 });
    await vi.waitFor(async () => {
      await render();
      expect(el.querySelector('.fields')!.textContent).toContain('هدى');
    });
    expect(field<HTMLTextAreaElement>('#section-needs').value).toBe('What I typed');
  });

  it('marks a section whose assignee left the care team', async () => {
    const { el } = await open({ ...section, needsReassign: true, canAssign: true });
    expect(el.textContent).toContain('diagnosis.sections.needsReassign');
  });
});
