import { IepSessionRecord } from './data-access/session-models';
import { sara } from './testing/iep-data';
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
import {
  brought,
  complete,
  mood,
  other,
  planned,
  recording,
  sessionFile,
  slept,
} from './testing/session-data';

const FINISH = 'iep.record.finish.';
const BEFORE = 'iep.record.questions.BeforeSession';
const AFTER = 'iep.record.questions.DuringOrAfterSession';
const asking: IepSessionRecord = { ...recording, questions: [slept, brought, mood, other] };

const placed = (p: OpenedSession, place: 'top' | 'below') =>
  p.el.querySelector<HTMLElement>(`app-questions-before[place=${place}]`)!;
const askedIn = (root: Element) =>
  [...root.querySelectorAll('app-question-fields label')].map((l) =>
    words(l)!.replace(/ ?\*$/, '!'),
  );
/** The headings and the questions with their answers, where they are only read. */
const read = (p: OpenedSession) =>
  [...p.el.querySelectorAll('app-question-list :is(h3, li)')].map(words);
const fieldOf = (root: Element, id: string) =>
  root.querySelector<HTMLTextAreaElement>(`textarea[id$="-${id}"]`)!;
const answer = async (p: OpenedSession, field: HTMLTextAreaElement, text: string) => {
  field.focus();
  field.value = text;
  field.dispatchEvent(new Event('input'));
  await p.render();
};
const openSheet = async (p: OpenedSession) => {
  await p.click(p.el.querySelector<HTMLElement>('.finish'));
  await p.pass(200);
};
const inSheet = (p: OpenedSession, text: string) =>
  p.click(p.button(`${FINISH}${text}`, dialog()!));

useSessionClock();

describe('the questions of the session forms', () => {
  it('stand on a planned session with when each is asked, and do not hold the start back', async () => {
    const page = await openSession({ ...planned, questions: asking.questions });
    expect(read(page)).toEqual([
      ...[BEFORE, 'Slept well?', 'What did the child bring?'],
      ...[AFTER, 'How was the mood?', 'Anything else?'],
    ]);
    await page.click(page.button('iep.record.start'));
    page.http.expectOne(`${SESSION}/start`).flush(asking);
    await page.render();
    expect(page.el.querySelector('app-record-session')).not.toBeNull();
  });

  it('for before the session stand at the top of the board while a required one has no answer', async () => {
    const page = await openSession(asking);
    expect(askedIn(placed(page, 'top'))).toEqual(['Slept well?!']);
    expect(askedIn(placed(page, 'below'))).toEqual(['What did the child bring?']);
    const board = page.el.querySelector('app-session-board')!;
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(placed(page, 'top').compareDocumentPosition(board) & follows).toBeTruthy();
    expect(board.compareDocumentPosition(placed(page, 'below')) & follows).toBeTruthy();
    // The others are asked at the end.
    expect(page.el.textContent).not.toContain('How was the mood?');
  });

  it('leave the top once answered, but not while somebody writes', async () => {
    const page = await openSession(asking);
    const field = fieldOf(placed(page, 'top'), 'q1');
    await answer(page, field, 'Yes');
    expect(askedIn(placed(page, 'top'))).toEqual(['Slept well?!']);
    expect(askedIn(placed(page, 'below'))).toEqual(['What did the child bring?']);

    field.blur();
    await page.pass(400);

    expect(placed(page, 'top').textContent).toBe('');
    expect(askedIn(placed(page, 'below'))).toEqual(['Slept well?!', 'What did the child bring?']);
    expect(fieldOf(placed(page, 'below'), 'q1').value).toBe('Yes');
  });

  it('are saved with the record, and an answer that was taken away is sent as none', async () => {
    const page = await openSession({
      ...asking,
      questions: [slept, { ...brought, answer: 'Car' }],
    });
    await answer(page, fieldOf(placed(page, 'top'), 'q1'), ' Yes ');
    await answer(page, fieldOf(placed(page, 'below'), 'q2'), '');
    await page.pass(2_000);
    const sent = page.save();
    expect(sent.request.body.record.answers).toEqual([
      { questionId: 'q1', answer: 'Yes' },
      { questionId: 'q2', answer: null },
    ]);
    await page.take(sent, asking);
    expect(page.state()).toBe('saved');
  });

  it('are nothing that is sent when no form asks any', async () => {
    const page = await openSession(recording);
    await page.tap('Asks with two words', '7');
    await page.pass(2_000);
    expect(page.save().request.body.record).not.toHaveProperty('answers');
  });

  it('that is gone takes its answer along, says so once and holds nothing else up', async () => {
    const page = await openSession(asking);
    await page.tap('Asks with two words', '7');
    await answer(page, fieldOf(placed(page, 'top'), 'q1'), 'Yes');
    await page.pass(2_000);
    // A Supervisor took the form off the IEP.
    page.save().flush(...refusedWith('iep.session_answers.question_not_found', 404));
    await page.render();
    const now = { ...recording, questions: [mood] };
    page.http.expectOne(SESSION).flush(now);
    await page.render();

    const again = page.save();
    expect(again.request.body.record.answers).toEqual([{ questionId: 'q3', answer: null }]);
    expect(page.sent(again)).toEqual({ o1: 7 });
    await page.take(again, now);

    expect(page.state()).toBe('saved');
    const notice = page.el.querySelector('.gone')!;
    expect(words(notice)).toContain('Slept well?');
    expect(words(notice)).toContain('Yes');
    await page.click(page.button('common.close', notice));
    await page.tap('Asks with two words', '8');
    await page.pass(2_000);
    await page.take(page.save(), now);
    expect(page.el.querySelector('.gone')).toBeNull();
  });

  it('that is gone at the signature is said before anything is signed', async () => {
    const page = await openSession({ ...recording, questions: [mood] });
    await page.tap('Asks with two words', '7');
    await openSheet(page);
    await answer(page, fieldOf(dialog()!, 'q3'), 'Good');
    await inSheet(page, 'sign');
    page.http
      .expectOne(`${SESSION}/sign`)
      .flush(...refusedWith('iep.session_answers.question_not_found', 404));
    await page.render();
    page.http.expectOne(SESSION).flush(recording);
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe(
      'iep.errors.session_answers.question_not_found',
    );
    expect(dialog()!.querySelector('.questions')).toBeNull();

    await inSheet(page, 'sign');
    const { record } = page.http.expectOne(`${SESSION}/sign`).request.body;
    expect(record).not.toHaveProperty('answers');
    expect(record.results[0].score).toBe(7);
  });

  it('for during or after the session are in the sheet, with a required one from before that is open', async () => {
    const page = await openSession(asking);
    await openSheet(page);
    expect([...dialog()!.querySelectorAll('.questions h3')].map(words)).toEqual([BEFORE, AFTER]);
    expect(askedIn(dialog()!)).toEqual(['Slept well?!', 'How was the mood?!', 'Anything else?']);
  });

  it('are named when they are missing at the signature, and lead to their field', async () => {
    const board = recording.board.map((o) =>
      o.objectiveId === 'o1'
        ? {
            ...o,
            result: {
              ...{ score: 7, quantity: null, correct: null, attempts: null },
              ...{ helpGiven: null, note: null, percentage: null },
            },
          }
        : o,
    );
    const page = await openSession({ ...asking, board });
    await openSheet(page);
    const missing = () => dialog()!.querySelector('.missing')!;
    expect([...missing().querySelectorAll('li li')].map(words)).toEqual([
      'Slept well?',
      'How was the mood?',
    ]);
    await inSheet(page, 'sign');
    page.http.expectNone(`${SESSION}/sign`);
    await inSheet(page, 'completeNow');
    expect(document.activeElement).toBe(fieldOf(dialog()!, 'q1'));

    await answer(page, fieldOf(dialog()!, 'q1'), 'Yes');
    // It stays in the sheet while it is answered.
    expect(askedIn(dialog()!)).toHaveLength(3);
    await answer(page, fieldOf(dialog()!, 'q3'), 'Good');
    expect(words(missing())).toBe('iep.record.finish.nothingMissing');
  });

  it('that came since the page was opened are shown once the signature was refused for them', async () => {
    const page = await openSession(recording);
    await page.tap('Asks with two words', '7');
    await openSheet(page);
    await inSheet(page, 'sign');
    const sent = page.http.expectOne(`${SESSION}/sign`);
    sent.flush(...refusedWith('iep.sessions.missing', 409, { missing: ['Answer'] }));
    await page.render();
    page.http.expectOne(SESSION).flush({ ...recording, questions: [mood] });
    await page.render();
    expect(words(dialog()!.querySelector('.missing li'))).toBe(
      'iep.record.gaps.Answer How was the mood?',
    );
    await inSheet(page, 'completeNow');
    expect(document.activeElement).toBe(fieldOf(dialog()!, 'q3'));
  });

  it('are asked of an Incomplete session too, until it is completed', async () => {
    const page = await openSession({
      ...{ ...asking, status: 'Incomplete', runningSince: null, signedBy: sara },
      questions: [{ ...slept, answer: 'Yes', isMissing: false }, mood],
    });
    await openSheet(page);
    await answer(page, fieldOf(dialog()!, 'q3'), 'Good');
    await page.pass(2_000);
    expect(page.http.expectOne(RECORD).request.body.record.answers).toEqual([
      { questionId: 'q1', answer: 'Yes' },
      { questionId: 'q3', answer: 'Good' },
    ]);
  });

  it('are read with their answers by who cannot record the session, and have no field', async () => {
    const page = await openSession({
      ...complete,
      questions: [{ ...slept, answer: 'Yes', isMissing: false }],
      files: [sessionFile('f1')],
    });
    expect(read(page)).toEqual([BEFORE, 'Slept well?Yes']);
    expect(page.el.querySelector('textarea')).toBeNull();
  });
});
