import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { pressEscape, tryToClose } from '@shared/testing';
import { IepSessionRecord, SessionObjective } from './data-access/session-models';
import { mona, sara } from './testing/iep-data';
import { CONFLICT, openIep } from './testing/open-iep';
import {
  NO_ANSWER,
  OpenedSession,
  RECORD,
  SESSION,
  openSession,
  refusedWith,
  useSessionClock,
  words,
} from './testing/open-session';
import { arrivedAt, dialog } from './testing/page-actions';
import { asks, complete, planned, recording, withRecord } from './testing/session-data';

const ASKS = 'Asks with two words';
const GREETS = 'Greets by itself';
const NAMES = 'Names animals';
const PLUS = '+1 times';
const CORRECT = 'iep.record.correct';
const WRONG = 'iep.record.wrong';
const NONE = 'iep.record.notWorkedOn';
const FINISH = 'iep.record.finish.';

const inSheet = (p: OpenedSession, text: string) =>
  p.click(p.button(`${FINISH}${text}`, dialog()!));
const openSheet = async (p: OpenedSession) => {
  await p.click(p.el.querySelector<HTMLElement>('.finish'));
  // The dialog takes the focus once it has opened.
  await p.pass(200);
};
const field = (id: string) => dialog()!.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
const fill = async (p: OpenedSession, id: string, value: string) => {
  field(id).value = value;
  field(id).dispatchEvent(new Event('input'));
  await p.render();
};
const missingInSheet = () => [...dialog()!.querySelectorAll('.missing li')].map(words);
const sheetGone = async (p: OpenedSession) => {
  for (let i = 0; i < 40 && dialog(); i++) await p.pass(50);
  expect(dialog()).toBeNull();
};
const incomplete: IepSessionRecord = {
  ...recording,
  status: 'Incomplete',
  runningSince: null,
  actualMinutes: null,
  signedBy: sara,
  signedAt: '2026-04-07T08:00:00Z',
  board: recording.board.map((o) =>
    o === asks ? { ...o, result: { ...emptyResult(), score: 7 } } : o,
  ),
};
function emptyResult() {
  return {
    ...{ score: null, quantity: null, correct: null, attempts: null },
    ...{ helpGiven: null, note: null },
  };
}

useSessionClock();

describe('an objective on the board', () => {
  it.each(['InProgress', 'RuleMet'] as const)(
    'that is %s is recorded as one that is not started',
    async (status) => {
      const board = recording.board.map((o) => (o === asks ? { ...o, status } : o));
      const page = await openSession({ ...recording, board });
      expect(page.el.querySelectorAll('app-objective-card')).toHaveLength(3);
      expect(page.el.textContent).not.toContain('iep.record.states');
    },
  );
});

describe('the follow-up check of a Mastered objective', () => {
  const due: SessionObjective = { ...asks, status: 'Mastered', isFollowUpCheck: true };
  const over: SessionObjective = {
    ...due,
    canRecord: false,
    notRecordedBecause: 'Mastered',
    isFollowUpCheck: false,
  };
  const beforeCheck: SessionObjective = { ...over, notRecordedBecause: 'BeforeCheck' };
  const withCard = (o: SessionObjective): IepSessionRecord => ({
    ...recording,
    board: [o, ...recording.board.slice(1)],
  });
  const QUESTION = 'iep.record.followUpCheck.question';
  const TOO_EARLY = 'iep.errors.session_results.before_check';

  it('stands with those that are recorded, and says what it is and that it does not count', async () => {
    const page = await openSession(withCard(due));
    expect(page.el.querySelectorAll('app-objective-card')).toHaveLength(3);
    expect(words(page.card(ASKS))).toContain(QUESTION);
    expect(words(page.card(ASKS))).toContain('iep.record.followUpCheck.notCounted');
    expect(words(page.card(GREETS))).not.toContain(QUESTION);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    expect(page.sent(page.save())).toEqual({ o1: 7 });
  });

  it('is not recorded while another session has it', async () => {
    const page = await openSession(withCard(over));
    expect(page.el.querySelectorAll('app-objective-card')).toHaveLength(2);
    expect(page.el.textContent).toContain('iep.record.noLongerRecorded');
    expect(page.el.textContent).not.toContain(QUESTION);
    expect(page.el.textContent).not.toContain(TOO_EARLY);
  });

  it('says why a session that was held before its day does not take it', async () => {
    const page = await openSession(withCard(beforeCheck));
    expect(words(page.card(ASKS))).toContain(TOO_EARLY);
  });

  it('that is refused for its day is named on its card, once, with what is not saved', async () => {
    const page = await openSession(withCard(due));
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    page
      .save()
      .flush(...refusedWith('iep.session_results.before_check', 409, { objectiveId: 'o1' }));
    await page.render();
    for (const next of page.http.match(RECORD))
      next.flush(withRecord(withCard(beforeCheck), next.request.body.record));
    await page.render();
    expect(words(page.card(ASKS).querySelector('[role=alert]'))).toBe(
      `${TOO_EARLY} iep.record.notSavedValue 7 / 10`,
    );
    expect(words(page.card(ASKS))!.split(TOO_EARLY)).toHaveLength(2);
  });

  it('stays when the session gets an earlier day, which is refused at its field', async () => {
    const saved = withCard({ ...due, result: { ...emptyResult(), score: 7 } });
    const page = await openSession(saved);
    await openSheet(page);
    await fill(page, 'held-date', '2026-04-01');
    await page.pass(2_000);
    page
      .save()
      .flush(...refusedWith('iep.session_results.before_check', 409, { objectiveId: 'o1' }));
    await page.render();
    expect(words(dialog())).toContain(TOO_EARLY);
    expect(page.result(ASKS)).toBe('7 / 10');
    // It is no quarrel about the session, so it is not read again.
    page.http.expectNone(SESSION);
    for (const next of page.http.match(RECORD))
      expect(next.request.body.record.heldDate).toBe('2026-04-06');
  });

  it('is named in the record of a session that is complete', async () => {
    const result = { ...emptyResult(), score: 7 };
    const board = [{ ...over, result, isFollowUpCheck: true }];
    const page = await openSession({ ...complete, board });
    expect(words(page.el.querySelector('app-session-record-view'))).toContain(
      'iep.objectives.check.done',
    );
  });
});

describe('a Planned session', () => {
  it('says whose it is, its day and what will be recorded, and starts with one press', async () => {
    const page = await openSession(planned);
    expect(words(page.el.querySelector('h1'))).toBe('Reem');
    expect(words(page.el.querySelector('header p'))).toBe(
      'Speech therapy · iep.sessions.number 3 24',
    );
    // The way back is the page above, and no button says it again.
    expect(page.link('nav.sessionsWithStudents')!.getAttribute('href')).toBe('/iep/sessions');
    expect(page.link('iep.record.toMySessions')).toBeUndefined();
    expect(page.el.textContent).toContain('06/04/2026');
    expect(page.el.textContent).toContain('iep.sessions.statuses.Planned');
    expect([...page.el.querySelectorAll('.card ul li')].map(words)).toEqual([ASKS, GREETS, NAMES]);
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    await page.click(page.button('iep.record.start'));
    const start = page.http.expectOne(`${SESSION}/start`);
    expect(start.request.headers.get('If-Match')).toBe('"9"');
    start.flush(recording);
    await page.render();
    expect(page.title()).toBe('iep.record.runningSince 10:30');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(page.el.querySelectorAll('app-objective-card')).toHaveLength(3);
    expect(refresh).toHaveBeenCalledWith(true);
  });

  it('has no button and no list for who may not start it, and leads them to the IEP', async () => {
    const page = await openSession({ ...planned, canStart: false, isMine: false, board: [] });
    expect(page.button('iep.record.start')).toBeUndefined();
    expect(page.el.textContent).not.toContain('iep.record.toRecord');
    expect(page.link('iep.record.toIep')!.getAttribute('href')).toBe('/iep/ieps/i1#sessions-title');
  });

  it('says that the start was not reached, and goes on when only its answer was lost', async () => {
    const page = await openSession(planned);
    await page.click(page.button('iep.record.start'));
    page.http.expectOne(`${SESSION}/start`).flush(...NO_ANSWER);
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.record.notReached');
    await page.click(page.button('iep.record.start'));
    page.http.expectOne(`${SESSION}/start`).flush(...refusedWith('iep.sessions.already_started'));
    await page.render();
    page.http.expectOne(SESSION).flush(recording);
    await page.render();
    expect(page.title()).toBe('iep.record.runningSince 10:30');
    expect(page.el.querySelector('[role=alert]')).toBeNull();
  });

  it('says who started it first', async () => {
    const page = await openSession(planned);
    await page.click(page.button('iep.record.start'));
    page.http.expectOne(`${SESSION}/start`).flush(...refusedWith('iep.sessions.already_started'));
    await page.render();
    page.http.expectOne(SESSION).flush({ ...recording, recordedBy: mona });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toContain('iep.record.moved.Draft Mona');
    expect(page.title()).toBe('iep.record.runningSince 10:30');
  });

  it('of an earlier day is held today, or entered as already held without running', async () => {
    const past = { ...planned, needsRecording: true, canEnterAsHeld: true };
    const page = await openSession(past);
    expect(page.button('iep.record.start')).toBeDefined();
    await page.click(page.button('iep.record.alreadyHeld'));
    const start = page.http.expectOne(`${SESSION}/start`);
    expect(start.request.body).toEqual({ alreadyHeld: true });
    start.flush({ ...recording, runningSince: null });
    await page.render();
    expect(page.title()).toBe('iep.record.savedForLater');
  });

  it('says who or what is busy, with the way to that session for who may record it', async () => {
    const page = await openSession(planned);
    const refuse = async (code: string, rest: object) => {
      await page.click(page.button('iep.record.start'));
      page.http.expectOne(`${SESSION}/start`).flush(...refusedWith(code, 409, rest));
      await page.render();
      page.http.expectOne(SESSION).flush(planned);
      await page.render();
      return page.el.querySelector('app-start-refusal')!;
    };
    const room = await refuse('iep.sessions.room_busy', { roomId: 'r1', roomName: 'Blue' });
    expect(words(room)).toBe('iep.errors.sessions.room_busy Blue');
    expect(room.querySelector('a')).toBeNull();
    const teacher = await refuse('iep.sessions.teacher_busy', { runningSessionId: 'x8' });
    expect(words(teacher)).toContain('iep.errors.sessions.teacher_busy');
    expect(teacher.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x8');
  });

  it('that got another day meanwhile is shown with it, and can still be started', async () => {
    const page = await openSession(planned);
    await page.click(page.button('iep.record.start'));
    page.http.expectOne(`${SESSION}/start`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush({ ...planned, plannedDate: '2026-04-08', version: 12 });
    await page.render();
    expect(page.el.textContent).toContain('08/04/2026');
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.sessions.conflict');
    await page.click(page.button('iep.record.start'));
    const again = page.http.expectOne(`${SESSION}/start`);
    expect(again.request.headers.get('If-Match')).toBe('"12"');
  });

  it('is not found like any other page, and can be tried again when it could not be read', async () => {
    const page = await openIep('/iep/sessions/x3');
    page.http.expectOne(SESSION).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    page.http.expectOne(SESSION).flush(...refusedWith('iep.sessions.not_found', 404));
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.sessions.not_found');
    expect(page.button('common.retry')).toBeUndefined();
  });
});

describe('the board', () => {
  it('warns that the session is left open too long, and still saves it', async () => {
    const page = await openSession({ ...recording, isLeftOpenTooLong: true });
    expect(page.title()).toBe('iep.record.openSince 10:30');
    expect(words(page.el.querySelector('.alert-warning'))).toContain(
      'iep.record.leftOpenTooLong.title',
    );
    await page.tap(ASKS, '7');
    await page.pass(2000);
    expect(page.sent(page.save())).toEqual({ o1: 7 });
  });

  it('has the scores in groups by the help needed, and marks the one that was chosen', async () => {
    const page = await openSession(recording);
    const groups = [...page.card(ASKS).querySelectorAll('.scores [role=group]')];
    expect(
      groups.map((g) => [
        words(document.getElementById(g.getAttribute('aria-labelledby')!)),
        [...g.querySelectorAll('button')].map(words).join(' '),
      ]),
    ).toEqual([
      ['iep.record.scores.notShown', '0'],
      ['iep.record.scores.fullHelp', '1 2 3'],
      ['iep.record.scores.partialHelp', '4 5 6'],
      ['iep.record.scores.mostlyIndependent', '7 8 9'],
      ['iep.record.scores.mastered', '10'],
    ]);
    expect(page.result(ASKS)).toBe(NONE);
    await page.tap(ASKS, '0');
    // 0 is a result.
    expect(page.result(ASKS)).toBe('0 / 10');
    await page.tap(ASKS, '10');
    const pressed = page.card(ASKS).querySelectorAll('[aria-pressed=true]');
    expect([...pressed].map(words)).toEqual(['10']);
  });

  it('adds one, and takes a typed number with decimals or 0', async () => {
    const page = await openSession(recording);
    await page.tap(GREETS, PLUS);
    expect(page.result(GREETS)).toBe('1 times');
    await page.tap(GREETS, 'iep.record.typeNumber');
    const input = page.el.querySelector<HTMLInputElement>('#quantity-o2')!;
    expect(document.activeElement).toBe(input);
    await page.type('#quantity-o2', '1.1');
    await page.tap(GREETS, 'iep.record.numbersDone');
    expect(page.result(GREETS)).toBe('1.1 times');
    expect(words(document.activeElement)).toBe('iep.record.typeNumber');
    await page.tap(GREETS, PLUS);
    expect(page.result(GREETS)).toBe('2.1 times');
    await page.tap(GREETS, 'iep.record.typeNumber');
    await page.type('#quantity-o2', '-1');
    await page.tap(GREETS, 'iep.record.numbersDone');
    expect(words(page.card(GREETS))).toContain('validation.out_of_range');
    expect(page.result(GREETS)).toBe('2.1 times');
    await page.type('#quantity-o2', '0');
    // On leaving the field too, without the button.
    page.el.querySelector<HTMLInputElement>('#quantity-o2')!.blur();
    await page.render();
    expect(page.result(GREETS)).toBe('0 times');
  });

  it('counts correct and wrong answers with their share', async () => {
    const page = await openSession(recording);
    for (let i = 0; i < 7; i++) await page.tap(NAMES, CORRECT);
    for (let i = 0; i < 3; i++) await page.tap(NAMES, WRONG);
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 7 10 · 70%');
    await page.tap(NAMES, 'common.clear');
    expect(page.result(NAMES)).toBe(NONE);
    await page.tap(NAMES, WRONG);
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 0 1 · 0%');
  });

  it('takes typed numbers of correct answers and attempts, as one step', async () => {
    const page = await openSession(recording);
    const errors = () =>
      [...page.card(NAMES).querySelectorAll('[role=alert]')].map(words).filter(Boolean);
    await page.tap(NAMES, WRONG);
    await page.tap(NAMES, 'iep.record.typeNumbers');
    expect(document.activeElement).toBe(page.el.querySelector('#correct-o3'));
    await page.type('#correct-o3', '8');
    await page.type('#attempts-o3', '7');
    await page.tap(NAMES, 'iep.record.numbersDone');
    expect(errors()).toEqual(['iep.record.numbers.tooManyCorrect']);
    await page.type('#correct-o3', '0');
    await page.type('#attempts-o3', '0');
    await page.tap(NAMES, 'iep.record.numbersDone');
    expect(errors()).toEqual(['validation.out_of_range']);
    await page.type('#attempts-o3', '');
    await page.tap(NAMES, 'iep.record.numbersDone');
    expect(errors()).toEqual(['validation.required']);
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 0 1 · 0%');
    await page.type('#correct-o3', '٧');
    await page.type('#attempts-o3', '10');
    await page.tap(NAMES, 'iep.record.numbersDone');
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 7 10 · 70%');
    expect(words(document.activeElement)).toBe('iep.record.typeNumbers');
    await page.click(page.exactly('iep.record.undo', page.el));
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 0 1 · 0%');
  });

  it('comes right after one line that says since when it runs', async () => {
    const page = await openSession(recording);
    const parts = [...page.el.querySelector('.line')!.parentElement!.children].map((e) =>
      e.tagName === 'APP-SESSION-BOARD' ? 'board' : e.className,
    );
    expect(parts.indexOf('board') - parts.indexOf('line')).toBe(1);
    // With its day when that was not today.
    TestBed.resetTestingModule();
    const older = await openSession({ ...recording, runningSince: '2026-04-06T07:30:00Z' });
    expect(older.title()).toBe('iep.record.runningSince 06/04/2026 10:30');
    expect(older.button('iep.record.saveForLater')).toBeDefined();
    TestBed.resetTestingModule();
    // One that does not run is saved by itself, and that is all.
    const saved = await openSession({ ...recording, runningSince: null });
    expect(saved.title()).toBe('iep.record.savedForLater');
    expect(saved.button('iep.record.saveForLater')).toBeUndefined();
    expect(saved.button('iep.record.undoStart')).toBeDefined();
  });

  it('takes the help given and a note of a result, and asks no help of a rating', async () => {
    const page = await openSession(recording);
    await page.tap(NAMES, 'iep.record.helpAndNote');
    expect(words(page.card(NAMES))).toContain('iep.record.resultFirst');
    expect(page.el.querySelector('#note-o3')).toBeNull();
    await page.tap(NAMES, CORRECT);
    await page.tap(NAMES, 'iep.record.help.Verbal');
    await page.type('#note-o3', 'With pictures');
    await page.tap(ASKS, '4');
    await page.tap(ASKS, 'iep.record.note');
    expect(page.button('iep.record.help.Verbal', page.card(ASKS))).toBeUndefined();
    await page.pass(2_000);
    const { results } = page.save().request.body.record;
    expect(results[2]).toMatchObject({ helpGiven: 'Verbal', note: 'With pictures' });
    expect(results[0]).toMatchObject({ helpGiven: null, note: null });
  });

  it('takes one tap after the other back, up to the opening, and says what', async () => {
    const page = await openSession(recording);
    const button = () => page.exactly('iep.record.undo', page.el);
    const undo = () => page.click(button());
    const isOff = () => button().getAttribute('aria-disabled') === 'true';
    expect(isOff()).toBe(true);
    const why = button().getAttribute('aria-describedby')!;
    expect(document.getElementById(why)!.textContent).toBe('iep.record.nothingToUndo');
    await page.tap(NAMES, CORRECT);
    await page.tap(NAMES, WRONG);
    await page.tap(ASKS, '7');
    await page.tap(NAMES, 'common.clear');
    await undo();
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 1 2 · 50%');
    expect(page.said()).toBe(
      'iep.record.said.undone Names animals iep.record.ofAttempts 1 2 · 50%',
    );
    await undo();
    expect(page.said()).toBe(`iep.record.said.undone ${ASKS} ${NONE}`);
    // After a save too: it is saved again.
    await page.pass(2_000);
    await page.take(page.save(), recording);
    await undo();
    expect(page.result(NAMES)).toBe('iep.record.ofAttempts 1 1 · 100%');
    await page.pass(2_000);
    expect(page.sent(page.save())).toEqual({ o3: '1/1' });
    await undo();
    expect(page.result(NAMES)).toBe(NONE);
    expect(isOff()).toBe(true);
  });

  it('tells a screen reader nothing for a tap or a save that went well', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.pass(2_000);
    await page.take(page.save(), recording);
    expect(page.said()).toBe('');
  });

  it('has the completed ones apart, and says why one without a responsible person is not recorded', async () => {
    const [first, second, third] = recording.board;
    const page = await openSession({
      ...recording,
      board: [
        first,
        { ...second, canRecord: false, notRecordedBecause: 'NoResponsible', responsible: null },
        { ...third, canRecord: false, notRecordedBecause: 'Mastered', status: 'Mastered' },
      ],
    });
    expect([...page.el.querySelectorAll('app-session-board h3')].map(words)).toEqual([
      'iep.record.board',
      'iep.record.others',
      'iep.record.noLongerRecorded',
    ]);
    expect(page.el.querySelectorAll('app-objective-card')).toHaveLength(1);
    expect(words(page.card(GREETS))).toContain('iep.record.noResponsible');
    expect(words(page.card(NAMES))).toContain('iep.record.states.Mastered');
    expect(page.card(NAMES).querySelector('.tap')).toBeNull();
  });

  it('opens the whole wording with its condition and criterion', async () => {
    const page = await openSession(recording);
    expect(words(page.card(ASKS))).not.toContain('From cards');
    await page.tap(ASKS, 'iep.record.all');
    expect(words(page.card(ASKS))).toContain('From cards');
    expect(words(page.card(ASKS))).toContain('Without help');
  });
});

describe('the start can be undone', () => {
  it('while nothing is recorded, after what was taken back is gone there too', async () => {
    const page = await openSession(recording);
    expect(page.button('iep.record.undoStart')).toBeDefined();
    await page.tap(ASKS, '7');
    expect(page.button('iep.record.undoStart')).toBeUndefined();
    await page.pass(2_000);
    await page.take(page.save(), recording);
    await page.click(page.exactly('iep.record.undo', page.el));
    await page.click(page.button('iep.record.undoStart'));
    const blank = page.save();
    expect(page.sent(blank)).toEqual({});
    await page.take(blank, { ...recording, version: 11 });
    const undo = page.http.expectOne(`${SESSION}/undo-start`);
    expect(undo.request.headers.get('If-Match')).toBe('"12"');
    undo.flush(planned);
    await page.render();
    expect(page.title()).toBe('iep.record.titles.Planned');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
  });
});

describe('"Save for later"', () => {
  it('ends the running and leads back', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.click(page.button('iep.record.saveForLater'));
    const sent = page.save();
    expect(sent.request.body.keepRunning).toBe(false);
    expect(page.sent(sent)).toEqual({ o1: 7 });
    await page.take(sent, recording, { runningSince: null });
    await arrivedAt(page, '/iep/sessions');
  });
});

describe('"Finish session"', () => {
  it('sums up, takes the date, the minutes and the notes, and signs with the last taps', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await page.tap(NAMES, CORRECT);
    await openSheet(page);
    const sheet = dialog()!;
    expect(words(sheet)).toContain('iep.record.worked.other 2');
    const lines = [...sheet.querySelectorAll('.results li')].map((li) =>
      [...li.children].map(words).join(': '),
    );
    expect(lines).toEqual([`${ASKS}: 7 / 10`, `${NAMES}: iep.record.ofAttempts 1 1 · 100%`]);
    expect(field('held-date').value).toBe('06/04/2026');
    expect(field('held-date').max).toBe('2026-04-07');
    expect(field('actual-minutes').value).toBe('45');
    expect(words(sheet)).not.toContain('iep.record.plannedWas');
    await fill(page, 'held-date', '2026-04-07');
    expect(words(sheet)).toContain('iep.record.heldAfter 1 day iep.record.plannedWas 06/04/2026');
    await fill(page, 'sessionNote', 'Went well');
    await fill(page, 'internalNote', 'Tired at the end');
    expect(words(sheet)).toContain('iep.record.internalNoteHint');
    expect(words(sheet)).toContain('iep.record.finish.signature Sara');
    expect(words(sheet)).toContain('iep.record.finish.nothingMissing');
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    await inSheet(page, 'sign');
    const sign = page.http.expectOne(`${SESSION}/sign`);
    expect(sign.request.body.finishLater).toBe(false);
    expect(sign.request.body.record).toMatchObject({
      ...{ heldDate: '2026-04-07', actualMinutes: 45 },
      ...{ sessionNote: 'Went well', internalNote: 'Tired at the end' },
    });
    expect(page.sent(sign)).toEqual({ o1: 7, o3: '1/1' });
    await page.take(sign, recording, {
      ...{ status: 'Complete', canRecord: false, runningSince: null },
      ...{ signedBy: sara, signedAt: '2026-04-07T08:00:00Z' },
    });
    await sheetGone(page);
    expect(page.title()).toBe('iep.record.titles.Complete');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(refresh).toHaveBeenCalledWith(true);
    // The record to read, with the difference in words.
    const record = words(page.el.querySelector('app-session-record-view'))!;
    for (const text of ['7 / 10', '07/04/2026', '1 day', '45 minutes', 'Tired at the end', 'Sara'])
      expect(record).toContain(text);
    expect(record).not.toContain(GREETS);
    await page.pass(60_000);
    page.http.expectNone(RECORD);
  });

  it('refuses a day after today or before the IEP, and does not save it', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    await fill(page, 'held-date', '2026-04-08');
    await inSheet(page, 'sign');
    expect(words(dialog())).toContain('iep.errors.sessions.held_in_future');
    expect(document.activeElement).toBe(field('held-date'));
    await fill(page, 'held-date', '2026-03-11');
    await inSheet(page, 'sign');
    expect(words(dialog())).toContain('iep.errors.sessions.held_before_start 12/03/2026');
    page.http.expectNone(`${SESSION}/sign`);
    await page.pass(2_000);
    // What was tapped does not wait for it.
    expect(page.save().request.body.record.heldDate).toBe('2026-04-06');
  });

  it('follows what is typed with what is missing, and leads to the first thing', async () => {
    const page = await openSession(recording);
    await openSheet(page);
    expect(missingInSheet()).toEqual(['iep.record.gaps.Result']);
    await fill(page, 'actual-minutes', '');
    expect(missingInSheet()).toEqual(['iep.record.gaps.Result', 'iep.record.gaps.ActualMinutes']);
    await inSheet(page, 'sign');
    page.http.expectNone(`${SESSION}/sign`);
    expect(words(document.activeElement)).toBe('iep.record.missing');
    await inSheet(page, 'completeNow');
    await sheetGone(page);
    expect(words(document.activeElement)).toBe(ASKS);
    await page.tap(ASKS, '7');
    await openSheet(page);
    // What was typed is still there.
    expect(field('actual-minutes').value).toBe('');
    await inSheet(page, 'sign');
    await inSheet(page, 'completeNow');
    expect(document.activeElement).toBe(field('actual-minutes'));
    expect(page.button(`${FINISH}sign`, dialog()!)).toBeDefined();
  });

  it('signs to finish later, and shows what is missing on top', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    await fill(page, 'actual-minutes', '');
    await inSheet(page, 'sign');
    await inSheet(page, 'signLater');
    const sign = page.http.expectOne(`${SESSION}/sign`);
    expect(sign.request.body.finishLater).toBe(true);
    await page.take(sign, recording, { ...incomplete, board: incomplete.board });
    await sheetGone(page);
    expect(page.title()).toBe('iep.record.titles.Incomplete');
    expect(words(page.el)).toContain('iep.record.missing iep.record.gaps.ActualMinutes');
    expect(page.el.textContent).not.toContain('iep.record.running');
    expect(page.button('iep.record.undoStart')).toBeUndefined();
  });

  it('shows a list of the API that the page did not expect in the same way', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    await inSheet(page, 'sign');
    page.http
      .expectOne(`${SESSION}/sign`)
      .flush(...refusedWith('iep.sessions.missing', 409, { missing: ['HeldDate'] }));
    await page.render();
    expect(missingInSheet()).toEqual(['iep.record.gaps.HeldDate']);
    await inSheet(page, 'completeNow');
    expect(document.activeElement).toBe(field('held-date'));
  });

  it('stays open over a value that was refused, and not once that is corrected', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    await fill(page, 'actual-minutes', '0');
    pressEscape();
    await page.pass(200);
    expect(dialog()).not.toBeNull();
    await fill(page, 'actual-minutes', '30');
    pressEscape();
    await sheetGone(page);
  });

  it('stays open without a connection, and knows a signature whose answer was lost', async () => {
    const page = await openSession(recording);
    await page.tap(ASKS, '7');
    await openSheet(page);
    await inSheet(page, 'sign');
    const lost = page.http.expectOne(`${SESSION}/sign`);
    tryToClose();
    await page.pass(200);
    expect(dialog()).not.toBeNull();
    await page.fail(lost);
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.record.notReached');
    await inSheet(page, 'sign');
    page.http.expectOne(`${SESSION}/sign`).flush(...refusedWith('iep.sessions.complete'));
    await page.render();
    page.http.expectOne(SESSION).flush(
      withRecord(recording, lost.request.body.record, {
        ...{ status: 'Complete', canRecord: false, runningSince: null },
        ...{ signedBy: sara, signedAt: '2026-04-07T08:00:00Z' },
      }),
    );
    await sheetGone(page);
    expect(page.title()).toBe('iep.record.titles.Complete');
    expect(page.el.querySelector('app-session-changed [role=alert]')).toBeNull();
  });
});

describe('an Incomplete session', () => {
  it('saves by itself, and is completed only with "Save and complete"', async () => {
    const page = await openSession(incomplete);
    await openSheet(page);
    expect(page.exactly(`${FINISH}complete`, dialog()!)).toBeUndefined();
    await fill(page, 'actual-minutes', '30');
    expect(page.exactly(`${FINISH}complete`, dialog()!)).toBeDefined();
    await page.pass(2_000);
    const saved = await page.take(page.save(), incomplete);
    // Nothing completes by itself.
    expect(words(page.el)).toContain('iep.record.readyToComplete');
    await page.click(page.exactly(`${FINISH}complete`, dialog()!));
    const complete = page.http.expectOne(`${SESSION}/complete`);
    expect(complete.request.headers.get('If-Match')).toBe('"11"');
    await page.take(complete, saved, {
      ...{ status: 'Complete', canRecord: false },
      ...{ completedBy: mona, completedAt: '2026-04-07T09:00:00Z' },
    });
    await sheetGone(page);
    expect(page.title()).toBe('iep.record.titles.Complete');
    expect(words(page.el)).toContain('iep.record.byAt Mona 07/04/2026');
  });

  it('is read by who may not record it, with what is missing', async () => {
    const page = await openSession({ ...incomplete, canRecord: false, isMine: false });
    expect(page.el.querySelector('app-record-bar')).toBeNull();
    expect(words(page.el)).toContain('iep.record.gaps.ActualMinutes');
    expect(words(page.el.querySelector('app-session-record-view'))).toContain('7 / 10');
  });
});

it('a Draft that is hidden says only that somebody records it', async () => {
  const page = await openSession({
    ...recording,
    ...{ isContentHidden: true, canRecord: false, isMine: false, board: [] },
    ...{ heldDate: null, actualMinutes: null, runningSince: null, recordedBy: null },
  });
  expect(words(page.el)).toContain('iep.record.hidden');
  expect(page.el.querySelector('app-session-record-view')).toBeNull();
  expect(words(page.el)).not.toContain('iep.record.running');
});
