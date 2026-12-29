import { GuardianPart, Iep } from './data-access/models';
import { activated, completed, readOnly, sara, started } from './testing/iep-data';
import { CONFLICT, HISTORY, IEP, openPlan } from './testing/open-iep';
import { Opened, checkboxOf } from './testing/page-actions';

const WHOLE = `${IEP}/guardian-view/cancelled`;
const T = 'iep.guardianView';
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-guardian-view-card')!;

const cancelled = (isCancelledShown: boolean, parts: GuardianPart[] = ['Services']): Iep => ({
  ...completed,
  status: 'Cancelled',
  ended: { how: 'Cancelled', at: '2026-06-01T08:00:00Z', by: sara, reason: 'By mistake' },
  guardianView: { ...completed.guardianView!, parts, isCancelledShown },
});
/** Answers a change, and the history that is read again after it. */
async function answer(p: Opened, url: string, iep: Iep) {
  p.http.expectOne(url).flush({ ...iep, version: iep.version + 1 });
  await p.render();
  p.http
    .match((r) => r.url === HISTORY)
    .forEach((r) => r.flush({ items: [], page: 1, pageSize: 10, totalCount: 0 }));
  await p.render();
}

describe('what the guardian sees of an IEP that ended', () => {
  it('can be changed on a Completed one, in words for something that ended', async () => {
    const page = await openPlan(completed);
    expect(words(card(page))).toContain(`${T}.about.Completed`);
    await page.click(page.button('iep.edit', card(page)));
    expect(card(page).textContent).toContain(`${T}.sessionDetails`);
    expect(card(page).textContent).not.toContain('PhotosVideosAndFiles');
    await page.click(checkboxOf(card(page), 'iep.guardianParts.Services'));
    await page.click(page.button('common.save', card(page)));
    expect(page.asked).toEqual([]);
    const { guardianView } = completed;
    await answer(page, `${IEP}/guardian-view`, {
      ...completed,
      guardianView: { ...guardianView!, parts: ['Progress'] },
    });
    expect(words(card(page).querySelector('.parts'))).toBe('iep.guardianParts.Progress');
  });

  it('says of a Cancelled one first that they do not see it, and shows it after a question', async () => {
    const page = await openPlan(cancelled(false));
    expect(words(card(page).querySelector('p'))).toBe(`${T}.cancelled.hidden`);
    expect(words(card(page))).toContain(`${T}.about.CancelledHidden`);
    expect(words(card(page))).toContain(`${T}.cancelled.showHint`);
    page.confirms.answer = false;
    await page.click(page.button(`${T}.cancelled.show`, card(page)));
    page.http.expectNone(WHOLE);
    page.confirms.answer = true;
    const button = page.button(`${T}.cancelled.show`, card(page))!;
    await page.click(button);
    expect(page.asked.at(-1)).toMatchObject({
      messageKey: `${T}.cancelled.confirm.message`,
      params: { parts: 'iep.guardianParts.Services' },
    });
    const { request } = page.http.match(WHOLE)[0] ?? page.http.expectOne(WHOLE);
    expect(request.body).toEqual({ isShown: true });
    expect(request.headers.get('If-Match')).toBe('"8"');
  });

  it('keeps the focus on the button that shows it and hides it again, which is at once', async () => {
    const page = await openPlan(cancelled(false));
    const button = page.button(`${T}.cancelled.show`, card(page))!;
    button.focus();
    await page.click(button);
    await answer(page, WHOLE, cancelled(true));
    expect(words(card(page).querySelector('p'))).toBe(`${T}.cancelled.shown`);
    expect(page.button(`${T}.cancelled.hide`, card(page))).toBe(button);

    const before = page.asked.length;
    await page.click(button);
    expect(page.asked).toHaveLength(before);
    const hide = page.http.expectOne(WHOLE);
    expect(hide.request.body).toEqual({ isShown: false });
    hide.flush(cancelled(false));
    await page.render();
    expect(words(card(page).querySelector('p'))).toBe(`${T}.cancelled.hidden`);
  });

  it('names the medications in the question when medical information is among the parts', async () => {
    const page = await openPlan(cancelled(false, ['Services', 'MedicalInformation']));
    page.confirms.answer = false;
    await page.click(page.button(`${T}.cancelled.show`, card(page)));
    expect(page.asked.at(-1)!.messageKey).toBe(`${T}.cancelled.confirm.withMedical`);
  });

  it('has nothing to show without a part', async () => {
    const page = await openPlan(cancelled(false, []));
    expect(card(page).textContent).toContain(`${T}.cancelled.nothingToShow`);
    expect(page.button(`${T}.cancelled.show`, card(page))).toBeUndefined();
  });

  it('says why it was refused, with the IEP as it is now', async () => {
    const page = await openPlan(cancelled(true));
    await page.click(page.button(`${T}.cancelled.hide`, card(page)));
    page.http.expectOne(WHOLE).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...cancelled(false), version: 9 });
    await page.render();
    expect(words(card(page).querySelector('[role=alert]'))).toBe('iep.errors.conflict');
    expect(card(page).textContent).toContain(`${T}.cancelled.hidden`);
  });

  it('is only to read for who may not change it', async () => {
    const page = await openPlan(readOnly(cancelled(true)));
    expect(card(page).textContent).toContain(`${T}.cancelled.shown`);
    expect(card(page).textContent).not.toContain('Hint');
    expect(card(page).querySelector('button')).toBeNull();
  });

  it('is not there on a Draft that was cancelled', async () => {
    const page = await openPlan({ ...cancelled(false), guardianView: null });
    expect(card(page)).toBeNull();
  });
});

describe('what the page says beside a text that the guardian reads', () => {
  const PARTS: GuardianPart[] = ['PresentLevel', 'FamilyPriorities', 'StudentViews'];
  const HINTS = [
    'iep.presentLevel.guardianReads',
    'iep.notes.family-priorities.guardianReads',
    'iep.notes.student-views.guardianReads',
  ];
  const seeing = (iep: Iep, ...parts: GuardianPart[]): Iep => ({
    ...iep,
    guardianView: { ...iep.guardianView!, parts },
  });

  it.each([
    ['nothing on a Draft', started, []],
    ['nothing while the parts are off', activated, []],
    ['that they read the present level', seeing(activated, PARTS[0]), [HINTS[0]]],
    ['that they read the priorities', seeing(activated, PARTS[1]), [HINTS[1]]],
    ["that they read the student's views", seeing(activated, PARTS[2]), [HINTS[2]]],
    ['so to a reader and after the end too', readOnly(seeing(completed, ...PARTS)), HINTS],
    ['so of a Cancelled IEP that is shown', cancelled(true, PARTS), HINTS],
    ['nothing of a Cancelled IEP that is hidden', cancelled(false, PARTS), []],
  ])('is %s', async (_, iep, hints) => {
    const page = await openPlan(iep);
    expect(HINTS.filter((hint) => page.el.textContent!.includes(hint))).toEqual(hints);
  });
});

describe('showing medical information', () => {
  const tickAndSave = async (page: Opened) => {
    await page.click(page.button('iep.edit', card(page)));
    await page.click(checkboxOf(card(page), 'iep.guardianParts.MedicalInformation'));
    await page.click(page.button('common.save', card(page)));
  };
  const VIEW = `${IEP}/guardian-view`;

  it('asks first, and keeps what was ticked when the answer is no', async () => {
    const page = await openPlan(activated);
    page.confirms.answer = false;
    await tickAndSave(page);
    expect(page.asked.at(-1)!.titleKey).toBe(`${T}.medical.title`);
    page.http.expectNone(VIEW);
    expect(checkboxOf(card(page), 'iep.guardianParts.MedicalInformation').checked).toBe(true);
    page.confirms.answer = true;
    await page.click(page.button('common.save', card(page)));
    expect(page.http.expectOne(VIEW).request.body.guardianSees).toContain('MedicalInformation');
  });

  it('is not asked while the whole IEP is hidden, because nothing is shown yet', async () => {
    const page = await openPlan(cancelled(false));
    await tickAndSave(page);
    expect(page.asked).toEqual([]);
    page.http.expectOne(VIEW);
  });

  it('is hidden at once', async () => {
    const view = { ...activated.guardianView!, parts: ['MedicalInformation'] as GuardianPart[] };
    const page = await openPlan({ ...activated, guardianView: view });
    await tickAndSave(page);
    expect(page.asked).toEqual([]);
    expect(page.http.expectOne(VIEW).request.body).toEqual({ guardianSees: [] });
  });
});
