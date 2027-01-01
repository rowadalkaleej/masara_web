import { expectFocusOn } from '@shared/testing';
import { mona } from './testing/iep-data';
import { CONFLICT } from './testing/open-iep';
import {
  NO_ANSWER,
  RECORD,
  SESSION,
  openSession,
  refusedWith,
  useSessionClock,
  words,
} from './testing/open-session';
import { asks, recording, withRecord } from './testing/session-data';

const ASKS = 'Asks with two words';
const GREETS = 'Greets by itself';
const NAMES = 'Names animals';
const PLUS = '+1 times';
const CORRECT = 'iep.record.correct';
const WRONG = 'iep.record.wrong';
const NONE = 'iep.record.notWorkedOn';

/** Each difference with its name and its values. */
const rows = (panel: Element) =>
  [...panel.querySelectorAll('li')].map((li) =>
    [...li.querySelectorAll('.name, dt, dd')].map(words).join(' '),
  );

const visibility = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

useSessionClock();
afterEach(() => Reflect.deleteProperty(document, 'visibilityState'));

describe('the board of a session saves by itself', () => {
  it('with one request for many taps, 2 seconds after the last one, and goes on running', async () => {
    const page = await openSession(recording);
    expect(page.state()).toBe('saved');
    await page.tap(ASKS, '7');
    await page.pass(1_500);
    await page.tap(GREETS, PLUS);
    await page.tap(GREETS, PLUS);
    await page.tap(NAMES, CORRECT);
    await page.tap(NAMES, WRONG);
    expect(page.state()).toBe('notSaved');
    page.http.expectNone(RECORD);
    await page.pass(2_000);
    const sent = page.save();
    expect(sent.request.method).toBe('PUT');
    expect(sent.request.headers.get('If-Match')).toBe('"10"');
    expect(sent.request.body.keepRunning).toBe(true);
    expect(sent.request.body.record).toMatchObject({ heldDate: '2026-04-06', actualMinutes: 45 });
    expect(page.sent(sent)).toEqual({ o1: 7, o2: 2, o3: '1/2' });
    expect(page.state()).toBe('saving');
    await page.take(sent, recording);
    expect(page.state()).toBe('saved');
    await page.pass(60_000);
    page.http.expectNone(RECORD);
  });

  it('sends what is tapped during a save with the next one, and never two at once', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const first = page.save();
    await page.tap(GREETS, PLUS);
    await page.pass(5_000);
    page.http.expectNone(RECORD);
    await page.take(first, recording);
    // The answer has 1. The person is at 2.
    expect(page.result(GREETS)).toBe('2 times');
    const second = page.save();
    expect(second.request.headers.get('If-Match')).toBe('"11"');
    expect(page.sent(second)).toEqual({ o2: 2 });
  });

  it('does not bring back what was cleared, or typed anew, while a save was on its way', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.tap(NAMES, CORRECT);
    await page.click(page.button('iep.record.helpAndNote', page.card(NAMES)));
    await page.type('#note-o3', 'with ');
    await page.pass(2_000);
    const first = page.save();
    await page.tap(ASKS, 'common.clear');
    await page.type('#note-o3', 'with pictures');
    const saved = await page.take(first, recording);
    expect(page.result(ASKS)).toBe(NONE);
    expect(page.el.querySelector<HTMLTextAreaElement>('#note-o3')!.value).toBe('with pictures');
    await page.pass(2_000);
    const second = page.save();
    // Only a blank one clears it: what is left out stays.
    const blank = { score: null, quantity: null, correct: null, attempts: null };
    expect(second.request.body.record.results[0]).toEqual({
      ...{ objectiveId: 'o1', ...blank, helpGiven: null, note: null },
    });
    expect(second.request.body.record.results[2]).toMatchObject({ note: 'with pictures' });
    await page.take(second, saved);
    expect(page.result(ASKS)).toBe(NONE);
  });

  it('leaves the result of somebody else out, and shows it', async () => {
    const theirs = {
      ...asks,
      canRecord: false,
      notRecordedBecause: 'NotYours' as const,
      responsible: mona,
      result: { ...withRecord(recording, given({ o1: 4 })).board[0].result! },
    };
    const page = await openSession({ ...recording, board: [theirs, ...recording.board.slice(1)] });
    expect(page.result(ASKS)).toBe('4 / 10');
    expect(page.card(ASKS).querySelectorAll('.choice')).toHaveLength(0);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const { results } = page.save().request.body.record;
    expect(results.map((r: { objectiveId: string }) => r.objectiveId)).toEqual(['o2', 'o3']);
  });

  it('at once when the page goes out of sight', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '3');
    visibility('hidden');
    expect(page.sent(page.save())).toEqual({ o1: 3 });
  });
});

describe('a session that is left open too long', () => {
  const tooLong = { ...recording, isLeftOpenTooLong: true };
  const warning = (page: { el: HTMLElement }) => words(page.el.querySelector('.alert-warning'));
  const HOUR = 60 * 60_000;

  it('is noticed at twice its length', async () => {
    const page = await openSession(recording);
    // It is 45 minutes long and began half an hour ago, so an hour is left.
    await page.pass(HOUR - 60_000);
    page.http.expectNone(SESSION);
    await page.pass(60_000);
    page.http.expectOne(SESSION).flush(tooLong);
    await page.render();
    expect(warning(page)).toContain('iep.record.leftOpenTooLong.title');
    await page.pass(HOUR);
    page.http.expectNone(SESSION);
  });

  it('is asked for once more when there is no connection at that moment', async () => {
    const page = await openSession(recording);
    await page.pass(HOUR);
    page.http.expectOne(SESSION).flush(...NO_ANSWER);
    await page.pass(30_000);
    page.http.expectOne(SESSION).flush(tooLong);
    await page.render();
    expect(warning(page)).toContain('iep.record.leftOpenTooLong.title');
  });

  it('is noticed when the page is seen again, without losing what is tapped meanwhile', async () => {
    const page = await openSession(recording);
    visibility('visible');
    const asked = page.http.expectOne(SESSION);
    await page.tap(ASKS, '7');
    asked.flush(tooLong);
    await page.render();
    expect(warning(page)).toContain('iep.record.leftOpenTooLong.title');
    expect(page.result(ASKS)).toContain('7');
    await page.pass(2_000);
    expect(page.sent(page.save())).toEqual({ o1: 7 });
  });

  it('sends what is not saved in place of reading the session, and the answer says it', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    visibility('visible');
    page.http.expectNone(SESSION);
    await page.take(page.save(), recording, { isLeftOpenTooLong: true });
    expect(warning(page)).toContain('iep.record.leftOpenTooLong.title');
    expect(page.result(ASKS)).toContain('7');
  });

  it('lets the person choose when somebody else recorded it while they tapped', async () => {
    const page = await openSession(recording);
    visibility('visible');
    const asked = page.http.expectOne(SESSION);
    await page.tap(ASKS, '7');
    asked.flush(withRecord({ ...recording, recordedBy: mona }, given({ o1: 4 })));
    await page.render();
    expect(words(page.el.querySelector('app-session-changed'))).toContain(
      'iep.record.conflict.by Mona',
    );
    expect(page.result(ASKS)).toContain('7');
  });
});

/** A record with these scores. */
function given(scores: Record<string, number>) {
  const { heldDate, actualMinutes, sessionNote, internalNote } = recording;
  return {
    ...{ heldDate, actualMinutes, sessionNote, internalNote },
    results: Object.entries(scores).map(([objectiveId, score]) => ({
      ...{ objectiveId, score, quantity: null, correct: null, attempts: null },
      ...{ helpGiven: null, note: null },
    })),
  };
}

describe('without a connection', () => {
  it('keeps what was tapped, says so, and tries again with growing pauses until it is saved', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    await page.fail(page.save());
    expect(page.state()).toBe('notSaved');
    expect(words(page.el.querySelector('.state'))).toContain('iep.record.triesAgain');
    expect(page.said()).toBe('iep.record.said.notSaved');
    await page.pass(2_000);
    const second = page.save();
    // A tap does not make the next try come sooner.
    second.flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.tap(GREETS, PLUS);
    await page.pass(2_500);
    page.http.expectNone(RECORD);
    await page.pass(3_000);
    const third = page.save();
    expect(page.sent(third)).toEqual({ o2: 2 });
    await page.take(third, recording);
    expect(page.state()).toBe('saved');
    expect(page.said()).toBe('iep.record.said.savedAgain');
  });

  it('tries at once when the browser is online, when the page is seen again, and by the button', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    await page.fail(page.save());
    window.dispatchEvent(new Event('online'));
    await page.render();
    await page.fail(page.save());
    visibility('visible');
    await page.render();
    await page.fail(page.save());
    await page.click(page.button('iep.record.saveNow'));
    const sent = page.save();
    expect(page.sent(sent)).toEqual({ o2: 1 });
    page.button('iep.record.saveNow')!.focus();
    await page.take(sent, recording);
    expectFocusOn('iep.record.saveStates.saved');
  });

  it('goes on without a word when only the answer was lost', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const lost = page.save();
    await page.fail(lost);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const refused = page.save();
    expect(refused.request.headers.get('If-Match')).toBe('"10"');
    refused.flush(...CONFLICT);
    await page.render();
    const there = withRecord(recording, lost.request.body.record);
    page.http.expectOne(SESSION).flush(there);
    await page.render();
    expect(page.el.querySelector('app-session-changed [role=alert]')).toBeNull();
    const next = page.save();
    expect(next.request.headers.get('If-Match')).toBe('"11"');
    expect(page.sent(next)).toEqual({ o2: 2 });
    await page.take(next, there);
    expect(page.state()).toBe('saved');
  });

  it('does not say "Saved" when a tap is taken back that the API can have got', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const lost = page.save();
    await page.fail(lost);
    await page.click(page.exactly('iep.record.undo', page.el));
    expect(page.state()).toBe('notSaved');
    await page.pass(2_000);
    page.save().flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush(withRecord(recording, lost.request.body.record));
    await page.render();
    expect(page.result(GREETS)).toBe(NONE);
    expect(page.sent(page.save())).toEqual({});
  });
});

describe('when somebody else changed the record', () => {
  async function conflict() {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    page.save().flush(...CONFLICT);
    await page.render();
    const theirs = withRecord(recording, given({ o1: 3, o2: 0 }), {
      recordedBy: mona,
      version: 14,
    });
    // Mona said it as a score, and this one is measured by a quantity.
    theirs.board[1].result = { ...theirs.board[1].result!, score: null, quantity: 5 };
    page.http.expectOne(SESSION).flush(theirs);
    await page.render();
    return { page, theirs };
  }

  it('says who, shows both, and saves nothing before the person chose', async () => {
    const { page } = await conflict();
    const panel = page.el.querySelector('app-session-changed [role=alert]')!;
    expect(words(panel)).toContain('iep.record.conflict.by Mona');
    expect(rows(panel)).toEqual([
      `${ASKS} iep.record.conflict.here 7 / 10 iep.record.conflict.there 3 / 10`,
      `${GREETS} iep.record.conflict.here ${NONE} iep.record.conflict.there 5 times`,
    ]);
    expect(page.state()).toBe('notSaved');
    // It goes on while the student works, and waits.
    await page.tap(NAMES, CORRECT);
    await page.pass(120_000);
    page.http.expectNone(RECORD);
    const title = panel.querySelector('h2');
    await page.click(page.button('iep.record.conflict.show'));
    expect(document.activeElement).toBe(title);
    page.button('iep.record.saveForLater')!.focus();
    await page.click(page.button('iep.record.saveForLater'));
    page.http.expectNone(RECORD);
    expect(document.activeElement).toBe(title);
  });

  it('takes the values of the page over those that are there, when the person wants it', async () => {
    const { page } = await conflict();
    await page.click(page.button('iep.record.conflict.takeMine'));
    const sent = page.save();
    expect(sent.request.headers.get('If-Match')).toBe('"14"');
    expect(page.sent(sent)).toEqual({ o1: 7 });
    expect(page.el.querySelector('app-session-changed [role=alert]')).toBeNull();
  });

  it('or those that are there, and goes on from them', async () => {
    const { page } = await conflict();
    await page.click(page.button('iep.record.conflict.takeTheirs'));
    expect(page.result(ASKS)).toBe('3 / 10');
    expect(page.result(GREETS)).toBe('5 times');
    expect(page.state()).toBe('saved');
    page.http.expectNone(RECORD);
    // There is no tap of this page left in it.
    expect(page.exactly('iep.record.undo', page.el).getAttribute('aria-disabled')).toBe('true');
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    const sent = page.save();
    expect(sent.request.headers.get('If-Match')).toBe('"14"');
    expect(page.sent(sent)).toEqual({ o1: 3, o2: 6 });
  });

  it.each([
    { to: 'Complete', code: 'iep.sessions.complete', says: 'iep.record.moved.Complete Mona' },
    { to: 'Planned', code: 'iep.sessions.not_started', says: 'iep.record.moved.Planned' },
  ] as const)('says that it is $to by now, and what is not saved', async ({ to, code, says }) => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    page.save().flush(...refusedWith(code));
    await page.render();
    const isPlanned = to === 'Planned';
    page.http.expectOne(SESSION).flush({
      ...recording,
      status: to,
      canRecord: false,
      canStart: isPlanned,
      signedBy: isPlanned ? null : mona,
      signedAt: isPlanned ? null : '2026-04-07T08:00:00Z',
      heldDate: isPlanned ? null : recording.heldDate,
      actualMinutes: isPlanned ? null : 45,
      version: 12,
    });
    await page.render();
    const alert = page.el.querySelector('app-session-changed [role=alert]')!;
    expect(words(alert)).toContain(says);
    expect(rows(alert)).toEqual([`${ASKS} iep.record.conflict.here 7 / 10`]);
    expect(page.title()).toBe(`iep.record.titles.${to}`);
    expect(page.el.querySelector('app-session-board')).toBeNull();
    await page.pass(120_000);
    page.http.expectNone(RECORD);
  });

  it('shows at its card why one objective is refused, and saves the rest', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.tap(GREETS, PLUS);
    await page.pass(2_000);
    page.save().flush(...refusedWith('iep.session_results.stopped', 409, { objectiveId: 'o1' }));
    await page.render();
    const rest = page.save();
    expect(page.sent(rest)).toEqual({ o2: 1 });
    const stopped = {
      ...asks,
      status: 'Stopped' as const,
      canRecord: false,
      notRecordedBecause: 'Stopped' as const,
    };
    await page.take(rest, { ...recording, board: [stopped, ...recording.board.slice(1)] });
    const alert = words(page.card(ASKS).querySelector('[role=alert]'))!;
    expect(alert).toContain('iep.errors.session_results.stopped');
    expect(alert).toContain('iep.record.notSavedValue 7 / 10');
    expect(page.card(ASKS).querySelectorAll('.choice')).toHaveLength(0);
    expect(page.state()).toBe('saved');
  });

  it('keeps the card of an objective that went to somebody else, with what is not saved', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    page.save().flush(...refusedWith('iep.session_results.not_yours', 403, { objectiveId: 'o1' }));
    await page.render();
    await page.take(page.save(), { ...recording, board: recording.board.slice(1) });
    expect(words(page.card(ASKS))).toContain('iep.errors.session_results.not_yours');
    expect(words(page.card(ASKS))).toContain('7 / 10');
  });
});

describe('leaving the page of a session', () => {
  it('saves first, and does not ask', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    const left = page.router.navigateByUrl('/iep/sessions');
    await page.render();
    await page.take(page.save(), recording);
    expect(await left).toBe(true);
    expect(page.asked).toHaveLength(0);
  });

  it('asks when it could not be saved, and stays after a no', async () => {
    const page = await openSession(recording);
    page.confirms.answer = false;
    await page.tap(ASKS, '7');
    const left = page.router.navigateByUrl('/iep/sessions');
    await page.render();
    page.save().flush(...NO_ANSWER);
    await page.render();
    expect(await left).toBe(false);
    expect(page.asked).toHaveLength(1);
    expect(page.result(ASKS)).toBe('7 / 10');
  });

  it('asks when the answer takes too long', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    const left = page.router.navigateByUrl('/iep/sessions');
    await page.pass(5_000);
    expect(await left).toBe(true);
    expect(page.asked).toHaveLength(1);
  });

  it('has the browser ask before it closes, while something is not saved', async () => {
    const page = await openSession(recording);
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    await page.tap(ASKS, '7');
    expect(closing()).toBe(true);
    await page.take(page.save(), recording);
    expect(closing()).toBe(false);
  });
});
