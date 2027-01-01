import { TestBed } from '@angular/core/testing';
import { expectFocusWaitsOn, pressEscape, tryToClose } from '@shared/testing';
import { IepSessionRecord, SessionChange } from './data-access/session-models';
import { mona, sara } from './testing/iep-data';
import { CONFLICT } from './testing/open-iep';
import {
  NO_ANSWER,
  OpenedSession,
  SESSION,
  openSession,
  refusedWith,
  useSessionClock,
  words,
} from './testing/open-session';
import { dialog } from './testing/page-actions';
import { changeable, complete, proposed } from './testing/session-data';

const ASKS = 'Asks with two words';
const GREETS = 'Greets by itself';
const CHANGE = 'iep.record.change.';
const CHANGES = 'iep.record.changes.';
const CHANGE_URL = `${SESSION}/changes`;

/** As its staff member gets it, and as a Supervisor does. */
const mine: IepSessionRecord = { ...changeable, canPropose: true };
const supervised: IepSessionRecord = { ...changeable, isMine: false, canChange: true };

const alerts = (p: OpenedSession, root: ParentNode = p.el) =>
  [...root.querySelectorAll('[role=alert]')].map(words).filter(Boolean);
/** Opens the board on a copy of the session. */
async function openChange(session: IepSessionRecord) {
  const page = await openSession(session);
  const kind = session.canChange ? 'change' : 'propose';
  await page.click(page.exactly(`${CHANGE}${kind}.open`, page.el));
  await page.render();
  return page;
}
const openSheet = async (p: OpenedSession) => {
  await p.click(p.el.querySelector<HTMLElement>('.finish'));
  await p.pass(200);
};
const sheetGone = async (p: OpenedSession) => {
  for (let i = 0; i < 40 && dialog(); i++) await p.pass(50);
  expect(dialog()).toBeNull();
};
const fill = async (p: OpenedSession, id: string, value: string) => {
  const field = dialog()!.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await p.render();
};
const sendButton = (kind = 'propose') =>
  [...dialog()!.querySelectorAll('button')].find((b) => words(b) === `${CHANGE}${kind}.send`)!;
/** What differs, as "name: label value, label value". */
const rows = (root: ParentNode) =>
  [...root.querySelectorAll('app-record-differences li')].map(
    (li) =>
      `${words(li.querySelector('.name'))}: ` +
      [...li.querySelectorAll('dl > div')]
        .map((side) => [...side.children].map(words).join(' '))
        .join(', '),
  );
/** Taps 8 in place of 7, and gives the reason. */
async function readyToSend(session: IepSessionRecord) {
  const page = await openChange(session);
  await page.tap(ASKS, '8');
  await openSheet(page);
  await fill(page, 'change-reason', ' Typed it wrong ');
  return page;
}

useSessionClock();

describe('a change of a Complete session', () => {
  it('is made on a copy: nothing is saved by itself, nothing runs and no start is undone', async () => {
    const page = await openChange(mine);
    expect(page.title()).toBe(`${CHANGE}propose.title`);
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(page.el.textContent).toContain(`${CHANGE}byItself`);
    expect(page.button('iep.record.undoStart')).toBeUndefined();
    expect(page.button('iep.record.saveForLater')).toBeUndefined();
    expect(page.result(ASKS)).toBe('7 / 10');
    await page.tap(ASKS, '8');
    await page.pass(60_000);
    page.http.expectNone((r) => r.url.startsWith('/api'));
    expect(words(page.el.querySelector('app-record-bar .state'))).toBe(`${CHANGE}count 1`);
    await page.click(page.exactly('iep.record.undo', page.el));
    expect(page.result(ASKS)).toBe('7 / 10');
    expect(page.said()).toBe(`iep.record.said.undone ${ASKS} 7 / 10`);
    expect(words(page.el.querySelector('app-record-bar .state'))).toBe(`${CHANGE}nothing`);
  });

  it('can give a result to an objective that has none', async () => {
    const page = await openChange(mine);
    await page.tap(GREETS, '+1 times');
    await openSheet(page);
    await fill(page, 'change-reason', 'Forgot it');
    await page.click(sendButton());
    expect(page.sent(page.http.expectOne(CHANGE_URL))).toEqual({ o1: 7, o2: 1 });
  });

  it('corrects a result of an objective that was Mastered or Stopped since, and gives them no new one', async () => {
    const [asks, greets] = changeable.board;
    const board: IepSessionRecord['board'] = [
      { ...asks, status: 'Mastered' },
      { ...greets, status: 'Stopped', canRecord: false, notRecordedBecause: 'Stopped' },
    ];
    const page = await openChange({ ...supervised, board });
    expect([...page.el.querySelectorAll('app-objective-card h4')].map(words)).toEqual([ASKS]);
    expect(words(page.card(ASKS))).toContain('iep.record.states.Mastered');
    expect(words(page.card(GREETS))).toContain('iep.record.states.Stopped');
    expect(page.card(GREETS).querySelector('.tap')).toBeNull();
    // Cleared by mistake, it can be given again.
    await page.tap(ASKS, 'common.clear');
    expect(page.result(ASKS)).toBe('iep.record.notWorkedOn');
    await page.tap(ASKS, '6');
    expect(page.result(ASKS)).toBe('6 / 10');
  });

  it('sums up what differs, needs a reason, and is off while nothing differs', async () => {
    const page = await openChange(mine);
    await openSheet(page);
    expect(sendButton().disabled).toBe(true);
    expect(words(document.getElementById(sendButton().getAttribute('aria-describedby')!))).toBe(
      `${CHANGE}nothing`,
    );
    await fill(page, 'actual-minutes', '30');
    await fill(page, 'sessionNote', 'Went very well');
    expect(rows(dialog()!)).toEqual([
      `iep.record.actualMinutes: ${CHANGE}before 45 minutes, ${CHANGE}after 30 minutes`,
      `iep.record.sessionNote: ${CHANGE}before Went well, ${CHANGE}after Went very well`,
    ]);
    // It says before sending what counts until somebody decides.
    expect(words(dialog())).toContain(`${CHANGE}oldCounts`);
    await page.click(sendButton());
    expect(alerts(page, dialog()!)).toEqual(['validation.required']);
    page.http.expectNone(CHANGE_URL);
    await fill(page, 'actual-minutes', '');
    expect([...dialog()!.querySelectorAll('.missing li')].map(words)).toEqual([
      'iep.record.gaps.ActualMinutes',
    ]);
    expect(sendButton().disabled).toBe(true);
  });

  it('is sent to a Supervisor with the whole record, and then waits on top of the page', async () => {
    const page = await readyToSend(mine);
    expect(rows(dialog()!)).toEqual([`${ASKS}: ${CHANGE}before 7 / 10, ${CHANGE}after 8 / 10`]);
    sendButton().focus();
    await page.click(sendButton());
    expectFocusWaitsOn(`${CHANGE}propose.send`);
    tryToClose();
    await page.pass(200);
    expect(dialog()).not.toBeNull();
    const sent = page.http.expectOne(CHANGE_URL);
    expect(sent.request.method).toBe('POST');
    expect(sent.request.headers.get('If-Match')).toBe('"20"');
    expect(sent.request.body).toMatchObject({
      reason: 'Typed it wrong',
      record: { heldDate: '2026-04-06', actualMinutes: 45, sessionNote: 'Went well' },
    });
    expect(page.sent(sent)).toEqual({ o1: 8 });
    sent.flush({ ...complete, hasWaitingChange: true, changes: [proposed], version: 21 });
    await page.render();
    await sheetGone(page);
    const waiting = page.el.querySelector('app-waiting-change')!;
    expect(page.title()).toBe(`${CHANGES}waits`);
    expect(words(waiting)).toContain(`${CHANGES}yours`);
    expect(waiting.querySelector('button')).toBeNull();
    // The old value counts.
    expect(words(page.el.querySelector('app-session-record-view'))).toContain('7 / 10');
    expect(words(document.activeElement)).toBe('iep.record.titles.Complete');
  });

  it('keeps its sheet open over a value that was refused, and not once that is corrected', async () => {
    const page = await openChange(mine);
    await openSheet(page);
    await fill(page, 'actual-minutes', '0');
    pressEscape();
    await page.pass(200);
    expect(dialog()).not.toBeNull();
    await fill(page, 'actual-minutes', '30');
    pressEscape();
    await sheetGone(page);
  });

  it('counts at once for who may change the IEP, who reads nothing of a Supervisor', async () => {
    const page = await readyToSend(supervised);
    expect(words(dialog())).not.toContain(`${CHANGE}oldCounts`);
    await page.click(sendButton('change'));
    page.http.expectOne(CHANGE_URL).flush({
      ...supervised,
      board: [{ ...complete.board[0], result: { ...complete.board[0].result!, score: 8 } }],
      changes: [{ ...proposed, status: 'Applied', by: mona }],
      version: 21,
    });
    await page.render();
    await sheetGone(page);
    expect(page.title()).toBe('iep.record.titles.Complete');
    expect(page.el.textContent).toContain(`${CHANGES}wasChanged`);
    expect(words(page.el.querySelector('app-session-record-view'))).toContain('8 / 10');
  });

  it('keeps the reason between the sheet and the board, and counts it as unsent', async () => {
    const page = await openChange(mine);
    const reason = () => dialog()!.querySelector<HTMLTextAreaElement>('#change-reason')!.value;
    await openSheet(page);
    await fill(page, 'change-reason', 'Typed it wrong');
    const toBoard = async () => {
      await page.click(page.button('iep.record.finish.back', dialog()!));
      await sheetGone(page);
    };
    await toBoard();
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/sessions');
    expect(page.asked).toHaveLength(1);
    await openSheet(page);
    expect(reason()).toBe('Typed it wrong');
    await toBoard();
    // It goes with the copy.
    page.confirms.answer = true;
    await page.click(page.el.querySelector<HTMLElement>(`[aria-label="${CHANGE}leave"]`));
    await page.click(page.exactly(`${CHANGE}propose.open`, page.el));
    await openSheet(page);
    expect(reason()).toBe('');
  });

  it('says to a substitute whose objectives these are, as while recording', async () => {
    const page = await openChange({ ...mine, provider: mona, substitute: sara });
    expect(words(page.el.querySelector('.line'))).toContain(
      'iep.record.substitute.objectivesOf Mona',
    );
  });

  it('asks before it is left with something in it', async () => {
    const page = await openChange(mine);
    const leave = () =>
      page.click(page.el.querySelector<HTMLElement>(`[aria-label="${CHANGE}leave"]`));
    await page.tap(ASKS, '8');
    page.confirms.answer = false;
    await leave();
    expect(page.asked[0].titleKey).toBe(`${CHANGE}lose.title`);
    await page.router.navigateByUrl('/iep/sessions');
    expect(page.asked).toHaveLength(2);
    expect(page.result(ASKS)).toBe('8 / 10');
    page.confirms.answer = true;
    await leave();
    expect(page.title()).toBe('iep.record.titles.Complete');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(words(page.el.querySelector('app-session-record-view'))).toContain('7 / 10');
  });

  it('keeps everything without an answer, and knows its own when it was only lost', async () => {
    const page = await readyToSend(mine);
    await page.click(sendButton());
    page.http.expectOne(CHANGE_URL).flush(...NO_ANSWER);
    await page.render();
    expect(alerts(page, dialog()!)).toEqual(['iep.record.notReached']);
    await page.click(sendButton());
    page.http.expectOne(CHANGE_URL).flush(...refusedWith('iep.session_changes.waiting'));
    await page.render();
    const change: SessionChange = { ...proposed, by: sara };
    page.http
      .expectOne(SESSION)
      .flush({ ...complete, hasWaitingChange: true, changes: [change], version: 21 });
    await page.render();
    await sheetGone(page);
    expect(page.el.querySelector('app-change-not-sent')).toBeNull();
    expect(page.title()).toBe(`${CHANGES}waits`);
  });

  it.each([
    {
      name: 'somebody else proposed one first',
      code: 'iep.session_changes.waiting',
      now: {
        ...complete,
        hasWaitingChange: true,
        changes: [{ ...proposed, by: mona, reason: 'Another one' }],
      },
      key: 'iep.errors.session_changes.waiting',
      says: '7 / 10',
    },
    {
      name: 'a Supervisor changed it',
      code: 'common.concurrency_conflict',
      now: {
        ...mine,
        board: [{ ...complete.board[0], result: { ...complete.board[0].result!, score: 5 } }],
        changes: [{ ...proposed, status: 'Applied' as const, by: mona }],
      },
      key: 'iep.sessions.conflict',
      says: '5 / 10',
    },
    {
      name: 'the IEP ended',
      code: 'iep.ieps.not_open',
      now: { ...complete, iep: { ...complete.iep, status: 'Completed' as const } },
      key: 'iep.record.moved.ended',
      says: '7 / 10',
    },
  ])(
    'keeps what was entered to read, beside what is there now, when $name',
    async ({ code, now, key, says }) => {
      const page = await readyToSend(mine);
      await page.click(sendButton());
      page.http.expectOne(CHANGE_URL).flush(...refusedWith(code));
      await page.render();
      page.http.expectOne(SESSION).flush({ ...now, version: 30 });
      await page.render();
      await sheetGone(page);
      const card = page.el.querySelector<HTMLElement>('app-change-not-sent')!;
      expect(words(card)).toContain(key);
      expect(rows(card)).toEqual([
        `${ASKS}: ${CHANGE}notSent.yours 8 / 10, ${CHANGE}notSent.now ${says}`,
      ]);
      expect(words(card)).toContain('Typed it wrong');
      expect(document.activeElement).toBe(card.querySelector('h2'));
      expect(words(page.el.querySelector('app-session-record-view'))).toContain(says);
      await page.click(page.button('common.close', card));
      expect(page.el.querySelector('app-change-not-sent')).toBeNull();
      expect(words(document.activeElement)).toBe('iep.record.titles.Complete');
    },
  );

  it('keeps what was entered above the board while the person tries again, until that is sent', async () => {
    const page = await readyToSend(mine);
    await page.click(sendButton());
    page.http.expectOne(CHANGE_URL).flush(...CONFLICT);
    await page.render();
    const result = { ...complete.board[0].result!, score: 5 };
    const now = { ...mine, board: [{ ...mine.board[0], result }, ...mine.board.slice(1)] };
    page.http.expectOne(SESSION).flush({ ...now, version: 30 });
    await page.render();
    await sheetGone(page);
    const card = () => page.el.querySelector('app-change-not-sent');
    await page.click(page.exactly(`${CHANGE}propose.open`, page.el));
    expect(words(card())).toContain('8 / 10');
    expect(words(document.activeElement)).toBe(`${CHANGE}propose.title`);
    // Letting go of the copy is not putting the card away.
    await page.click(page.el.querySelector<HTMLElement>(`[aria-label="${CHANGE}leave"]`));
    expect(card()).not.toBeNull();
    expect(words(document.activeElement)).toBe('iep.record.titles.Complete');
    await page.click(page.exactly(`${CHANGE}propose.open`, page.el));
    await page.tap(ASKS, '8');
    await openSheet(page);
    await fill(page, 'change-reason', 'Typed it wrong');
    await page.click(sendButton());
    page.http
      .expectOne(CHANGE_URL)
      .flush({ ...now, canPropose: false, hasWaitingChange: true, changes: [proposed] });
    await page.render();
    await sheetGone(page);
    expect(card()).toBeNull();
    expect(words(document.activeElement)).toBe('iep.record.titles.Complete');
  });

  it('goes on with the newest version when nobody changed what is recorded', async () => {
    const page = await readyToSend(mine);
    await page.click(sendButton());
    page.http.expectOne(CHANGE_URL).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush({ ...mine, version: 25 });
    await page.render();
    expect(alerts(page, dialog()!)).toEqual(['iep.sessions.conflict']);
    await page.click(sendButton());
    const again = page.http.expectOne(CHANGE_URL);
    expect(again.request.headers.get('If-Match')).toBe('"25"');
    expect(page.sent(again)).toEqual({ o1: 8 });
  });

  it('says on its card which result is refused, and holds nothing else up', async () => {
    const page = await openChange(mine);
    await page.tap(GREETS, '+1 times');
    await page.tap(ASKS, '8');
    await openSheet(page);
    await fill(page, 'change-reason', 'Forgot it');
    await page.click(sendButton());
    page.http
      .expectOne(CHANGE_URL)
      .flush(...refusedWith('iep.session_results.mastered', 409, { objectiveId: 'o2' }));
    await page.render();
    expect(alerts(page, dialog()!)).toEqual(['iep.errors.session_results.mastered']);
    expect(rows(dialog()!)).toHaveLength(1);
    expect(words(page.card(GREETS).querySelector('[role=alert]'))).toContain(
      'iep.record.notSavedValue 1 times',
    );
  });

  it('is offered to nobody else', async () => {
    const reader = await openSession({ ...complete, isMine: false });
    expect(reader.el.querySelectorAll('.ways button')).toHaveLength(0);
  });
});

describe('a change that waits', () => {
  const waiting: IepSessionRecord = {
    ...complete,
    hasWaitingChange: true,
    changes: [proposed],
    version: 21,
  };
  const deciding: IepSessionRecord = {
    ...waiting,
    isMine: false,
    canDecide: true,
    changes: [{ ...proposed, by: mona }],
  };
  const card = (p: OpenedSession) => p.el.querySelector<HTMLElement>('app-waiting-change')!;

  it('stands on top with who, when, why, and only what differs', async () => {
    const page = await openSession(deciding);
    expect(page.title()).toBe(`${CHANGES}decide`);
    expect(words(card(page))).toContain(`${CHANGES}proposedBy Mona 07/04/2026 11:00`);
    expect([...card(page).querySelectorAll('bdi')].map(words)).toContain('Typed it wrong');
    expect(rows(card(page))).toEqual([`${ASKS}: ${CHANGE}before 7 / 10, ${CHANGE}after 8 / 10`]);
    expect(page.button(`${CHANGE}change.open`)).toBeUndefined();
  });

  it('is accepted, and the new value counts', async () => {
    const page = await openSession(deciding);
    await page.click(page.exactly(`${CHANGES}accept`, page.el));
    const sent = page.http.expectOne(`${CHANGE_URL}/c1/accept`);
    expect(sent.request.headers.get('If-Match')).toBe('"21"');
    sent.flush({
      ...supervised,
      board: [{ ...complete.board[0], result: { ...complete.board[0].result!, score: 8 } }],
      changes: [
        {
          ...proposed,
          by: mona,
          status: 'Accepted',
          decidedBy: sara,
          decidedAt: '2026-04-07T09:00:00Z',
        },
      ],
      version: 22,
    });
    await page.render();
    expect(card(page)).toBeNull();
    expect(words(document.activeElement)).toBe('iep.record.titles.Complete');
    expect(words(page.el.querySelector('app-session-record-view'))).toContain('8 / 10');
    expect(page.el.textContent).toContain(`${CHANGES}wasChanged`);
  });

  it('is rejected with a reason, which is needed', async () => {
    const page = await openSession(deciding);
    await page.click(page.exactly(`${CHANGES}reject`, page.el));
    expect(document.activeElement!.id).toBe('reject-reason');
    await page.click(page.button(`${CHANGES}sendRejection`));
    expect(alerts(page)).toEqual(['validation.required']);
    page.http.expectNone(`${CHANGE_URL}/c1/reject`);
    await page.type('#reject-reason', 'The film shows 7');
    await page.click(page.button(`${CHANGES}sendRejection`));
    const sent = page.http.expectOne(`${CHANGE_URL}/c1/reject`);
    expect(sent.request.body).toEqual({ reason: 'The film shows 7' });
  });

  it('that somebody else decided first is shown with what became of it', async () => {
    const page = await openSession(deciding);
    await page.click(page.exactly(`${CHANGES}accept`, page.el));
    page.http
      .expectOne(`${CHANGE_URL}/c1/accept`)
      .flush(...refusedWith('iep.session_changes.not_waiting'));
    await page.render();
    page.http.expectOne(SESSION).flush({
      ...supervised,
      changes: [{ ...proposed, status: 'Rejected', decidedBy: mona, rejectReason: 'No' }],
      version: 22,
    });
    await page.render();
    expect(alerts(page)).toEqual(['iep.errors.session_changes.not_waiting']);
    expect(card(page)).toBeNull();
    expect(page.el.querySelector('app-past-changes')).not.toBeNull();
  });

  it('tells who proposed it that it waits, and a reader that the old values count', async () => {
    const own = await openSession(waiting);
    expect(words(card(own))).toContain(`${CHANGES}yours`);
    TestBed.resetTestingModule();
    const reader = await openSession({
      ...waiting,
      isMine: false,
      changes: [{ ...proposed, by: mona }],
    });
    expect(words(card(reader))).toContain(`${CHANGES}oldCounts`);
    expect(card(reader).querySelector('button')).toBeNull();
  });
});

describe('the earlier changes of a session', () => {
  it('are closed at first, each with its outcome, and the reason of a rejection', async () => {
    const decided = { decidedBy: mona, decidedAt: '2026-04-07T09:00:00Z' };
    const page = await openSession({
      ...complete,
      changes: [
        { ...proposed, id: 'c3', status: 'Rejected', ...decided, rejectReason: 'The film shows 7' },
        {
          ...{ ...proposed, id: 'c2', status: 'Rejected', rejectCode: 'IepEnded' },
          decidedAt: '2026-04-07T09:00:00Z',
        },
        { ...proposed, id: 'c1', status: 'Applied', by: mona },
      ],
    });
    const past = page.el.querySelector<HTMLElement>('app-past-changes')!;
    expect(past.querySelector('details')!.open).toBe(false);
    expect(words(past.querySelector('summary'))).toBe(`${CHANGES}past 3`);
    // What keeps its lines has only what a person wrote: a space of the template would move it in.
    const written = [...past.querySelectorAll('.text')].map((e) => e.textContent!);
    expect(written).toContain('The film shows 7');
    for (const text of written) expect(text).toBe(text.trim());
    expect(past.querySelector('.tag-problem')).not.toBeNull();
    const [rejected, byTheEnd, applied] = [...past.querySelectorAll('ol > li')].map(words);
    expect(rejected).toContain(`${CHANGES}outcomes.Rejected`);
    expect(rejected).toContain(`${CHANGES}decidedBy Mona 07/04/2026 12:00`);
    expect(rejected).toContain(`${CHANGES}rejectReason: The film shows 7`);
    expect(byTheEnd).toContain('iep.history.bySystem');
    expect(byTheEnd).toContain(`${CHANGES}rejectReason: iep.rejectCodes.IepEnded`);
    expect(applied).toContain(`${CHANGES}madeBy Mona`);
    expect(page.el.textContent).toContain(`${CHANGES}wasChanged`);
  });

  it('say nothing of a changed session when all were rejected', async () => {
    const page = await openSession({
      ...complete,
      changes: [{ ...proposed, status: 'Rejected', rejectReason: 'No' }],
    });
    expect(page.el.textContent).not.toContain(`${CHANGES}wasChanged`);
    expect(page.el.textContent).toContain('iep.record.completeHint');
  });
});
