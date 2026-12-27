import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { sara } from './testing/iep-data';
import { CONFLICT } from './testing/open-iep';
import {
  OpenedSession,
  RECORD,
  SESSION,
  openSession,
  refusedWith,
  useSessionClock,
  words,
} from './testing/open-session';
import { dialog } from './testing/page-actions';
import { planned, recording, withRecord } from './testing/session-data';

const ASKS = 'Asks with two words';
const GREETS = 'Greets by itself';
const NAMES = 'Names animals';
const PLUS = '+1 times';
const NONE = 'iep.record.notWorkedOn';
const DONE = 'iep.record.numbersDone';
const FINISH = 'iep.record.finish.';

const undo = (p: OpenedSession) => p.click(p.exactly('iep.record.undo', p.el));
/** The focus goes out of the field, and so out of its form. */
const leave = async (p: OpenedSession, id: string) => {
  const field = p.el.querySelector<HTMLInputElement>(id)!;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.blur();
  await p.render();
};
const openSheet = async (p: OpenedSession) => {
  await p.click(p.el.querySelector<HTMLElement>('.finish'));
  // The dialog takes the focus once it has opened.
  await p.pass(200);
};
const inSheet = (p: OpenedSession, text: string) =>
  p.click(p.exactly(`${FINISH}${text}`, dialog()!));
const fill = async (p: OpenedSession, id: string, value: string) => {
  const field = dialog()!.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await p.render();
};
const closeSheet = async (p: OpenedSession) => {
  await inSheet(p, 'back');
  for (let i = 0; i < 40 && dialog(); i++) await p.pass(50);
};
/** A note on an objective whose result was taken back. */
const looseNote = async (p: OpenedSession) => {
  await p.tap(NAMES, 'iep.record.correct');
  await p.tap(NAMES, 'iep.record.helpAndNote');
  await p.type('#note-o3', 'With pictures');
  await undo(p);
};
const complete = {
  ...{ status: 'Complete' as const, canRecord: false, runningSince: null },
  ...{ signedBy: sara, signedAt: '2026-04-07T08:00:00Z' },
};

useSessionClock();

describe('a typed number', () => {
  it('follows the value when it is taken back, raised or cleared', async () => {
    const page = await openSession(recording);
    const field = () => page.el.querySelector<HTMLInputElement>('#quantity-o2')!.value;
    await page.tap(GREETS, 'iep.record.typeNumber');
    await page.type('#quantity-o2', '5');
    await leave(page, '#quantity-o2');
    expect(page.result(GREETS)).toBe('5 times');
    await undo(page);
    expect(field()).toBe('');
    await page.tap(GREETS, DONE);
    expect(page.result(GREETS)).toBe(NONE);
    await page.tap(GREETS, 'iep.record.typeNumber');
    await page.tap(GREETS, PLUS);
    expect(field()).toBe('1');
    await page.tap(GREETS, 'common.clear');
    expect(field()).toBe('');
  });

  it('is not touched while somebody types it', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const sent = page.save();
    await page.tap(GREETS, 'iep.record.typeNumber');
    await page.type('#quantity-o2', '12');
    await page.take(sent, recording);
    expect(page.el.querySelector<HTMLInputElement>('#quantity-o2')!.value).toBe('12');
  });

  it('can have Arabic digits and the Arabic decimal sign, and is not lost when it cannot be read', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, 'iep.record.typeNumber');
    for (const text of ['5 or 6', '1,000']) {
      await page.type('#quantity-o2', text);
      await page.tap(GREETS, DONE);
      expect(page.el.querySelector<HTMLInputElement>('#quantity-o2')!.value).toBe(text);
      expect(words(page.card(GREETS).querySelector('[role=alert]'))).toBe('validation.number');
    }
    await page.type('#quantity-o2', '٢٫٥');
    await page.tap(GREETS, DONE);
    expect(page.result(GREETS)).toBe('2.5 times');
    await openSheet(page);
    await fill(page, 'actual-minutes', '٤٠');
    await page.pass(2_000);
    expect(page.save().request.body.record).toMatchObject({ actualMinutes: 40 });
    await fill(page, 'actual-minutes', 'forty');
    await inSheet(page, 'sign');
    page.http.expectNone(`${SESSION}/sign`);
    expect(words(dialog())).toContain('validation.number');
  });
});

describe('undoing the start', () => {
  it('takes no tap while its requests run, so that none is lost', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    await page.take(page.save(), recording);
    await undo(page);
    await page.click(page.button('iep.record.undoStart'));
    const blank = page.save();
    expect(page.el.querySelector('app-session-board')!.hasAttribute('inert')).toBe(true);
    await page.tap(GREETS, PLUS);
    expect(page.result(GREETS)).toBe(NONE);
    await page.take(blank, { ...recording, version: 11 });
    page.http.expectOne(`${SESSION}/undo-start`).flush(planned);
    await page.render();
    expect(page.title()).toBe('iep.record.titles.Planned');
  });

  it('stops when a result turns up in the save before it', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    await page.take(page.save(), recording);
    await undo(page);
    await page.click(page.button('iep.record.undoStart'));
    const there = withRecord(recording, { ...recording, results: [] }, { version: 12 });
    page.save().flush({
      ...there,
      board: recording.board.map((o) =>
        o.objectiveId === 'o2'
          ? { ...o, canRecord: false, notRecordedBecause: 'NotYours', result: { quantity: 3 } }
          : o,
      ),
    });
    await page.render();
    page.http.expectNone(`${SESSION}/undo-start`);
    expect(page.el.textContent).toContain('iep.errors.sessions.has_record');
  });

  it('is not offered while a note waits for its result', async () => {
    const page = await openSession(recording);
    expect(page.button('iep.record.undoStart')).toBeDefined();
    await looseNote(page);
    expect(page.result(NAMES)).toBe(NONE);
    expect(page.button('iep.record.undoStart')).toBeUndefined();
  });
});

describe('a note that waits for a result', () => {
  it('is named in the sheet, as one that is not kept', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    expect(dialog()!.querySelector('.loose')).toBeNull();
    await closeSheet(page);
    await looseNote(page);
    await openSheet(page);
    expect(words(dialog()!.querySelector('.loose'))).toBe(`iep.record.loose.inSheet ${NAMES}`);
  });

  it('is asked about before "Save for later"', async () => {
    const page = await openSession(recording);
    await looseNote(page);
    page.confirms.answer = false;
    await page.click(page.button('iep.record.saveForLater'));
    expect(page.asked).toHaveLength(1);
    expect(page.asked[0].messageKey).toBe('iep.record.loose.message');
    expect(page.asked[0].params!['names']).toContain(NAMES);
    page.http.expectNone(RECORD);
    expect(words(page.card(NAMES))).toContain('iep.record.noteWaits');
    page.confirms.answer = true;
    await page.click(page.button('iep.record.saveForLater'));
    await page.take(page.save(), recording, { runningSince: null });
    // Once is enough.
    expect(page.asked).toHaveLength(2);
  });

  it('is named when somebody else completes the session', async () => {
    const page = await openSession(recording);
    await looseNote(page);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    page.save().flush(...refusedWith('iep.sessions.complete'));
    await page.render();
    page.http
      .expectOne(SESSION)
      .flush({ ...recording, ...complete, signedBy: { ...sara, id: 'u9' }, version: 15 });
    await page.render();
    expect(words(page.el.querySelector('app-session-changed'))).toContain('With pictures');
  });
});

describe('a save whose answer was lost', () => {
  it.each([
    { step: 'sign', status: 'Draft' as const, url: `${SESSION}/sign` },
    { step: 'complete', status: 'Incomplete' as const, url: `${SESSION}/complete` },
    { step: 'later', status: 'Draft' as const, url: RECORD },
  ])('does not stand in the way of the next step: $step', async ({ step, status, url }) => {
    const opened = { ...recording, status };
    const page = await openSession(opened);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    const lost = page.save();
    await page.fail(lost);
    if (step === 'later') await page.click(page.button('iep.record.saveForLater'));
    else {
      await openSheet(page);
      await inSheet(page, step);
    }
    page.http.expectOne(url).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush(withRecord(opened, lost.request.body.record));
    await page.render();
    const again = page.http.expectOne(url);
    expect(again.request.headers.get('If-Match')).toBe('"11"');
    expect(page.el.textContent).not.toContain('iep.sessions.conflict');
    expect(page.el.querySelector('app-session-changed [role=alert]')).toBeNull();
    // Only once.
    again.flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush(withRecord(opened, lost.request.body.record));
    await page.render();
    page.http.expectNone(url);
    expect(document.body.textContent).toContain('iep.sessions.conflict');
  });
});

describe('what a screen reader hears', () => {
  const failing = async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    await page.fail(page.save());
    expect(page.said()).toBe('iep.record.said.notSaved');
    window.dispatchEvent(new Event('online'));
    await page.render();
    return page;
  };

  it('is not "Saved" when somebody else changed the record', async () => {
    const page = await failing();
    page.save().flush(...CONFLICT);
    await page.render();
    const theirs = withRecord(
      recording,
      { ...recording, results: [] },
      { version: 14, sessionNote: 'X' },
    );
    page.http.expectOne(SESSION).flush(theirs);
    await page.render();
    expect(page.el.querySelector('app-session-changed [role=alert]')).not.toBeNull();
    expect(page.said()).toBe('');
  });

  it('is not "Saved" when the session is gone, and what is not saved is listed', async () => {
    const page = await failing();
    page.save().flush(...refusedWith('iep.sessions.not_found', 404));
    await page.render();
    page.http.expectOne(SESSION).flush(...refusedWith('iep.sessions.not_found', 404));
    await page.render();
    expect(page.said()).toBe('');
    expect(page.el.textContent).toContain('iep.errors.sessions.not_found');
    expect(page.el.textContent).toContain('iep.record.moved.lost');
    const [row] = page.el.querySelectorAll('app-record-differences li');
    expect(words(row)).toContain(ASKS);
    expect(words(row)).toContain('7 / 10');
  });
});

it('the menu counts again when a later try finds the signature that had no answer', async () => {
  const page = await openSession(recording);
  await page.tap(ASKS, '7');
  await openSheet(page);
  await inSheet(page, 'sign');
  const lost = page.http.expectOne(`${SESSION}/sign`);
  await page.fail(lost);
  const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
  await page.pass(2_000);
  page.save().flush(...refusedWith('iep.sessions.complete'));
  await page.render();
  page.http.expectOne(SESSION).flush(withRecord(recording, lost.request.body.record, complete));
  await page.render();
  expect(page.title()).toBe('iep.record.titles.Complete');
  expect(refresh).toHaveBeenCalledWith(true);
});

it('the refusal of a held date goes when the date is changed', async () => {
  const page = await openSession(recording);
  await openSheet(page);
  await fill(page, 'held-date', '2026-04-07');
  await page.pass(2_000);
  page.save().flush(...refusedWith('iep.sessions.held_in_future', 400));
  await page.render();
  const alerts = () => words(page.el) + '';
  expect(alerts()).toContain('iep.errors.sessions.held_in_future');
  expect(words(dialog())).toContain('iep.errors.sessions.held_in_future');
  for (const waiting of page.http.match(RECORD)) waiting.flush({ ...recording, version: 11 });
  await fill(page, 'held-date', '2026-04-05');
  expect(alerts()).not.toContain('iep.errors.sessions.held_in_future');
  await page.pass(2_000);
  expect(page.save().request.body.record.heldDate).toBe('2026-04-05');
});
