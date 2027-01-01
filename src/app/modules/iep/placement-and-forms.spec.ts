import { expectFocusOn, tryToClose } from '@shared/testing';
import { IepFile, IepSessionForm } from './data-access/accommodation-models';
import { Iep } from './data-access/models';
import {
  entry,
  mona,
  offeredForm,
  readOnly,
  sara,
  speechForm,
  started,
  timetable,
} from './testing/iep-data';
import { CONFLICT, IEP, openPlan } from './testing/open-iep';
import { Opened, dialog, typeIn } from './testing/page-actions';

const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const valueOf = (root: ParentNode, label: string) => {
  const dt = [...root.querySelectorAll('dt')].find((e) => e.textContent!.trim() === label);
  return dt?.nextElementSibling ? words(dt.nextElementSibling) : undefined;
};
const alertOf = (root: ParentNode) => root.querySelector('[role=alert]')?.textContent;

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('the placement of an IEP', () => {
  const PLACEMENT = `${IEP}/placement`;
  const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-placement-card')!;
  const pick = (p: Opened, kind: string) =>
    p.click(card(p).querySelector<HTMLElement>(`input[type=radio][value=${kind}]`));
  const save = (p: Opened) => p.click(p.button('common.save', card(p)));
  const partial: Iep = {
    ...started,
    placement: { kind: 'PartialInclusion', periodsPerWeek: 6, sharedActivities: 'Art' },
  };

  it('is one choice of four, with two fields only for partial inclusion', async () => {
    const page = await openPlan(started);
    expect(card(page).textContent).toContain('iep.placement.none');
    await page.click(page.button('iep.placement.choose'));
    expect(card(page).querySelectorAll('input[type=radio]')).toHaveLength(4);
    await save(page);
    page.http.expectNone(PLACEMENT);
    expect(alertOf(card(page))).toContain('validation.required');
    await pick(page, 'SpecialClass');
    expect(document.getElementById('periods-per-week')).toBeNull();
    await pick(page, 'PartialInclusion');
    await typeIn(page, 'periods-per-week', '101');
    await save(page);
    page.http.expectNone(PLACEMENT);
    await typeIn(page, 'periods-per-week', '6');
    await typeIn(page, 'shared-activities', ' Art ');
    await save(page);
    const put = page.http.expectOne(PLACEMENT);
    expect(put.request.headers.get('If-Match')).toBe('"6"');
    expect(put.request.body).toEqual({
      kind: 'PartialInclusion',
      periodsPerWeek: 6,
      sharedActivities: 'Art',
    });
    put.flush({ ...partial, version: 7 });
    await page.render();
    expect(card(page).textContent).toContain('iep.placement.kinds.PartialInclusion');
    expect(valueOf(card(page), 'iep.placement.periodsPerWeek')).toBe('6');
    expect(valueOf(card(page), 'iep.placement.sharedActivities')).toBe('Art');
    expectFocusOn('iep.placement.title');
  });

  it('sends neither field with another choice, also when what was typed there is wrong', async () => {
    const page = await openPlan(partial);
    await page.click(page.button('iep.edit', card(page)));
    await typeIn(page, 'periods-per-week', '101');
    await pick(page, 'FullInclusion');
    await save(page);
    expect(page.http.expectOne(PLACEMENT).request.body).toEqual({
      kind: 'FullInclusion',
      periodsPerWeek: null,
      sharedActivities: null,
    });
  });

  it('keeps what was typed after a conflict, and takes the newest of the rest', async () => {
    const page = await openPlan(partial);
    await page.click(page.button('iep.edit', card(page)));
    await typeIn(page, 'periods-per-week', '8');
    await save(page);
    page.http.expectOne(PLACEMENT).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({
      ...partial,
      placement: { ...partial.placement!, sharedActivities: 'Sport' },
      version: 9,
    });
    await page.render();
    expect(alertOf(card(page))).toContain('iep.errors.conflict');
    await save(page);
    expect(page.http.expectOne(PLACEMENT).request.body).toEqual({
      kind: 'PartialInclusion',
      periodsPerWeek: 8,
      sharedActivities: 'Sport',
    });
  });

  it('asks before the page is left with a choice that is not saved, and forgets it on Cancel', async () => {
    const page = await openPlan(partial);
    await page.click(page.button('iep.edit', card(page)));
    await pick(page, 'FullInclusion');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    await page.click(page.button('common.cancel', card(page)));
    expect(card(page).textContent).toContain('iep.placement.kinds.PartialInclusion');
    await page.click(page.button('iep.edit', card(page)));
    expect(
      card(page).querySelector<HTMLInputElement>('input[value=PartialInclusion]')!.checked,
    ).toBe(true);
  });

  it('is read without a button by who may not change it', async () => {
    const page = await openPlan(readOnly(partial));
    expect(valueOf(card(page), 'iep.placement.periodsPerWeek')).toBe('6');
    expect(card(page).querySelector('button')).toBeNull();
  });
});

describe('the session forms of an IEP', () => {
  const FORMS = `${IEP}/session-forms`;
  const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-session-forms-card')!;
  const byMona: IepSessionForm = {
    id: 'f2',
    sessionForm: entry('mf', 'نموذج الحركة', 'Motor form'),
    addedBy: mona,
    addedAt: '2026-03-12T08:00:00Z',
  };
  const withForms = (sessionForms: IepSessionForm[], version = 6): Iep => ({
    ...started,
    sessionForms,
    version,
  });
  const answerOffer = async (p: Opened) => {
    p.http.expectOne(`${FORMS}/offer`).flush({
      sessionForms: [
        offeredForm('sf', 'Speech form', { discipline: entry('di', 'نطق', 'Speech') }),
        offeredForm('mf', 'Motor form', { isLinked: true }),
      ],
      otherAges: [],
      otherAgesCount: 0,
    });
    await p.render();
  };

  it('say which the system attached and who added the others', async () => {
    const page = await openPlan(readOnly(withForms([speechForm, byMona])));
    const [first, second] = [...card(page).querySelectorAll('li')].map(words);
    expect(first).toContain('Speech form iep.sessionForms.bySystem');
    expect(second).toContain('Motor form iep.sessionForms.addedBy Mona · 12/03/2026');
    expect(card(page).querySelector('button')).toBeNull();
  });

  it('are added from the offer, one by one in the same dialog', async () => {
    const page = await openPlan(withForms([speechForm]));
    await page.click(page.button('iep.sessionForms.add.open'));
    await answerOffer(page);
    const [has, free] = dialog()!.querySelectorAll<HTMLElement>('.offered');
    expect(has.textContent).toContain('iep.sessionForms.offer.onTheIep');
    expect(has.querySelector('button')).toBeNull();
    expect(free.textContent).toContain('iep.sessionForms.offer.linked');
    await page.click(free.querySelector('button'));
    const post = page.http.expectOne(FORMS);
    expect(post.request.headers.get('If-Match')).toBe('"6"');
    expect(post.request.body).toEqual({ sessionFormId: 'mf' });
    tryToClose();
    await page.render();
    expect(dialog()).not.toBeNull();
    post.flush(withForms([speechForm, byMona], 7));
    await page.render();
    expect(dialog()!.querySelectorAll('.offered button')).toHaveLength(0);
    expectFocusOn('Motor form');
    expect(card(page).querySelectorAll('li')).toHaveLength(2);
  });

  it('say why one was refused, and read the offer again', async () => {
    const page = await openPlan(withForms([]));
    await page.click(page.button('iep.sessionForms.add.open'));
    await answerOffer(page);
    await page.click(dialog()!.querySelector<HTMLElement>('.offered button'));
    page.http
      .expectOne(FORMS)
      .flush({ code: 'iep.session_forms.not_offered' }, { status: 400, statusText: 'Bad' });
    await page.render();
    page.http.expectOne(IEP).flush(withForms([], 9));
    await page.render();
    await answerOffer(page);
    expect(alertOf(dialog()!)).toContain('iep.errors.session_forms.not_offered');
  });

  it('are removed after a question', async () => {
    const page = await openPlan(withForms([speechForm]));
    page.confirms.answer = false;
    await page.click(page.button('common.remove', card(page)));
    page.http.expectNone(`${FORMS}/f1`);
    page.confirms.answer = true;
    await page.click(page.button('common.remove', card(page)));
    const gone = page.http.expectOne(`${FORMS}/f1`);
    expect(gone.request.method).toBe('DELETE');
    gone.flush(withForms([], 7));
    await page.render();
    expect(card(page).textContent).toContain('iep.sessionForms.empty');
    expectFocusOn('iep.sessionForms.title');
  });
});

describe('the regular class timetable of an IEP', () => {
  const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-class-timetable-card')!;
  const file = (id: string) => `${IEP}/class-timetables/${id}/file`;
  const earlier: IepFile = {
    ...timetable,
    id: 'c1',
    fileName: 'first.pdf',
    replacedAt: '2026-03-12T08:00:00Z',
  };
  const withTimetable: Iep = {
    ...started,
    classTimetable: timetable,
    earlierClassTimetables: [earlier],
  };
  const chooseFile = async (p: Opened, chosen: File) => {
    const input = card(p).querySelector<HTMLInputElement>('#class-timetable')!;
    Object.defineProperty(input, 'files', { value: [chosen], configurable: true });
    input.dispatchEvent(new Event('change'));
    await p.render();
  };
  const pdf = new File(['x'], 'class.pdf', { type: 'application/pdf' });
  /** The browser would go to the file. jsdom cannot make its address either. */
  const catchDownload = () => {
    const saved: string[] = [];
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    return saved;
  };
  afterEach(() => vi.restoreAllMocks());

  it('is attached as a file', async () => {
    const page = await openPlan(started);
    expect(card(page).textContent).toContain('iep.classTimetable.none');
    await page.click(page.button('iep.classTimetable.attach'));
    page.http.expectNone(`${IEP}/class-timetable`);
    expect(card(page).textContent).toContain('validation.required');
    await chooseFile(page, pdf);
    await page.click(page.button('iep.classTimetable.attach'));
    const put = page.http.expectOne(`${IEP}/class-timetable`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('If-Match')).toBe('"6"');
    expect((put.request.body as FormData).get('file')).toMatchObject({ name: 'class.pdf' });
    put.flush({ ...withTimetable, earlierClassTimetables: [], version: 7 });
    await page.render();
    expect(page.button('class.pdf')).toBeDefined();
    expect(valueOf(card(page), 'iep.classTimetable.attachedBy')).toContain('Sara · 12/03/2026');
    expect(page.button('iep.classTimetable.replace')).toBeDefined();
    // Nothing is left to save.
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(0);
  });

  it.each([
    [new File(['x'], 'a.docx', { type: 'application/msword' }), 'file_type'],
    [
      Object.defineProperty(new File(['x'], 'a.pdf', { type: 'application/pdf' }), 'size', {
        value: 10 * 1024 * 1024 + 1,
      }),
      'file_too_large',
    ],
  ])('refuses a file that the API would refuse (%#)', async (wrong, code) => {
    const page = await openPlan(started);
    await chooseFile(page, wrong);
    await page.click(page.button('iep.classTimetable.attach'));
    page.http.expectNone(`${IEP}/class-timetable`);
    expect(card(page).textContent).toContain(`iep.errors.class_timetable.${code}`);
  });

  it('asks before the page is left with a file that is not attached', async () => {
    const page = await openPlan(started);
    await chooseFile(page, pdf);
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });

  it('shows a Supervisor the earlier files, and who opened each', async () => {
    const page = await openPlan(withTimetable);
    const before = card(page).querySelector<HTMLElement>('.earlier')!;
    expect(before.textContent).toContain('first.pdf');
    expect(valueOf(before, 'iep.classTimetable.replacedAt')).toContain('12/03/2026');
    await page.click(page.button('common.files.openings.show', before));
    page.http
      .expectOne(`${IEP}/class-timetables/c1/openings`)
      .flush([{ openedBy: sara, openedAt: '2026-03-13T08:00:00Z' }]);
    await page.render();
    expect(dialog()!.querySelector('li')!.textContent).toContain('Sara');
  });

  it('is opened by a reader, who sees neither earlier files nor who opened it', async () => {
    const saved = catchDownload();
    const page = await openPlan(readOnly(withTimetable));
    expect(card(page).querySelector('.earlier')).toBeNull();
    expect(card(page).querySelector('form')).toBeNull();
    expect(card(page).querySelectorAll('button')).toHaveLength(1);
    await page.click(page.button('class.pdf'));
    page.http.expectOne(file('c2')).flush(new Blob(['x']));
    await page.render();
    expect(saved).toEqual(['class.pdf']);
  });

  it('says that a file is gone', async () => {
    const page = await openPlan(readOnly(withTimetable));
    await page.click(page.button('class.pdf'));
    page.http.expectOne(file('c2')).flush(null, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(alertOf(card(page))).toContain('iep.errors.class_timetable.not_found');
  });
});
