import { MyToday, SessionGroup } from './data-access/today-models';
import { API, openIep } from './testing/open-iep';
import { refusedWith, words } from './testing/open-session';
import { arrivedAt, dialog, dialogGone } from './testing/page-actions';
import { dayWith, groupOf, ofToday, recording } from './testing/session-data';

const TODAY = `${API}/sessions/mine/today`;
const WEEK = `${API}/sessions/mine/week`;
const GROUP = `${API}/sessions/groups/g1`;
const NOW = new Date('2026-04-07T08:00:00Z');
const SINCE = '2026-04-07T07:30:00Z';

const student = (name: string) => ({ ...recording.student, id: `s-${name}`, fullNameEn: name });
const member = (
  number: number,
  name: string,
  extra: Parameters<typeof ofToday>[2] = {},
  rest: Parameters<typeof ofToday>[3] = {},
) => ({ ...ofToday(number, name, extra, rest), student: student(name) });
const omar = member(1, 'Omar');
const reem = member(2, 'Reem');
const omarBusy = member(
  1,
  'Omar',
  { canStart: false },
  { blockedBy: ['iep.sessions.student_busy'] },
);

const open1 = (one: typeof omar, isLeftOpenTooLong = false) => ({
  student: one.student,
  session: { ...one.session, status: 'Draft' as const, canRecord: true, canStart: false },
  ...{ runningSince: SINCE, isLeftOpenTooLong, missing: null },
});
const started: SessionGroup = { id: 'g1', room: null, sessions: [open1(omar), open1(reem)] };
/** The week says of each session which group it is in. */
const weekWith = (groups: Record<string, string | null>) => ({
  ...{ today: '2026-04-07', startDate: '2026-04-05', endDate: '2026-04-09' },
  days: [
    {
      ...{ date: '2026-04-07', isSchoolDay: true, dayOffName: null },
      sessions: [omar, reem].map((one, i) => ({
        ...{ ...one, position: i + 1, groupId: groups[one.session.id] ?? null },
      })),
    },
  ],
});

async function open(day: MyToday) {
  const page = await openIep('/iep/today');
  const answer = async (now: MyToday) => {
    page.http.expectOne(TODAY).flush(now);
    await page.render();
  };
  const answerWeek = async (body: object | null) => {
    const asked = page.http.expectOne((r) => r.url === WEEK);
    if (body) asked.flush(body);
    else asked.flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    return asked.request.params.get('week');
  };
  await answer(day);
  const openSheet = async () => {
    await page.click(page.button('Omar'));
    return dialog()!;
  };
  const inSheet = (text: string) => page.button(text, dialog()!);
  /** The part of the sheet that is about this student. */
  const of = (name: string) =>
    [...dialog()!.querySelectorAll('li')].find((li) => words(li)!.startsWith(name))!;
  return { ...page, answer, answerWeek, openSheet, inSheet, of };
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
afterEach(() => {
  vi.useRealTimers();
  document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
});

describe('a group in the Today list', () => {
  it('is one row with the names of its students, and one in the count', async () => {
    const page = await open(dayWith([groupOf('g1', [omar, reem]), ofToday(3, 'Huda')]));
    expect(words(page.el.querySelector('h2'))).toBe('iep.today.left.other 2');
    expect([...page.el.querySelectorAll('app-today li')].map(words)).toEqual([
      expect.stringMatching(/^Omar and Reem ?iep\.group\.title$/),
      'Huda',
    ]);
  });

  it('that has a busy student stands under "Busy now" and says who that is', async () => {
    const page = await open(dayWith([groupOf('g1', [omarBusy, reem])]));
    expect(words(page.el.querySelector('h3'))).toBe('iep.today.busy');
    expect(words(page.el.querySelector('app-today li'))).toMatch(
      /Omar ?: ?iep\.errors\.sessions\.student_busy$/,
    );
    const sheet = await page.openSheet();
    expect(words(sheet.querySelector('[role=alert]'))).toBe(
      'Omar iep.errors.sessions.student_busy',
    );
    expect(page.inSheet('iep.record.start')).toBeUndefined();
  });

  it('that the teacher may no longer record as a whole is not busy, and a Supervisor can start it', async () => {
    const page = await open(
      dayWith([groupOf('g1', [omar], { canStart: false, blockedBy: ['iep.sessions.not_yours'] })]),
    );
    expect(page.el.querySelector('h3')).toBeNull();
    const sheet = await page.openSheet();
    expect(words(sheet.querySelector('[role=alert]'))).toBe('iep.group.notYours');
    expect(page.inSheet('iep.record.start')).toBeUndefined();
  });

  it('lists its students with their sessions, and starts them all at once', async () => {
    const page = await open(dayWith([groupOf('g1', [omar, reem])]));
    const sheet = await page.openSheet();
    expect(words(sheet.querySelector('h2'))).toBe('iep.group.title');
    expect(words(page.of('Reem'))).toMatch(/^Reem ?Speech therapy · .* 2 24 · 45 minutes/);
    await page.click(page.inSheet('iep.record.start'));
    const start = page.http.expectOne(`${GROUP}/start`);
    expect(start.request.body).toBeNull();
    start.flush(started);
    await page.render();
    await dialogGone(page as never);
    await page.answer(
      dayWith([], { running: started.sessions.map((s) => ({ ...s, missing: null })) }),
    );
    // The start has said which group it is.
    page.http.expectNone((r) => r.url === WEEK);
    expect(words(page.el.querySelector('h1'))).toBe('Omar and Reem');
    expect(words(document.activeElement)).toBe('iep.record.runningSince 10:30');
    expect(page.el.querySelectorAll('a, button')).toHaveLength(1);
    expect(page.link('iep.today.record')!.getAttribute('href')).toBe('/iep/groups/g1');
  });

  it('says of whom a refused start is, and what is in the way', async () => {
    const page = await open(dayWith([groupOf('g1', [omar, reem])]));
    await page.openSheet();
    await page.click(page.inSheet('iep.record.start'));
    page.http
      .expectOne(`${GROUP}/start`)
      .flush(...refusedWith('iep.sessions.student_busy', 409, { studentId: 's-Omar' }));
    await page.render();
    await page.answer(dayWith([groupOf('g1', [omarBusy, reem])]));
    const alerts = [...dialog()!.querySelectorAll('[role=alert]')].map(words);
    expect(alerts).toEqual(['Omar iep.errors.sessions.student_busy']);
  });

  it('goes on with the others once one is marked as not held', async () => {
    const page = await open(dayWith([groupOf('g1', [omar, reem])]));
    await page.openSheet();
    await page.click(page.button('iep.record.notHeld.open', page.of('Omar')));
    await page.click(dialog()!.querySelector<HTMLElement>('mat-radio-button input'));
    await page.click(page.inSheet('iep.record.notHeld.send'));
    page.http.expectOne(`${API}/sessions/x1/not-held`).flush({ ...recording, status: 'NotHeld' });
    await page.render();
    // Nobody is left to be in a group with.
    await page.answer(dayWith([reem]));
    expect(words(dialog()!.querySelector('h2'))).toBe('Reem');
    await page.click(page.inSheet('iep.record.start'));
    page.http.expectOne(`${API}/sessions/x2/start`);
  });

  it('enters the session of one student as already held', async () => {
    const page = await open(dayWith([groupOf('g1', [omar, reem])]));
    await page.openSheet();
    await page.click(page.button('iep.record.alreadyHeld', page.of('Reem')));
    const start = page.http.expectOne(`${API}/sessions/x2/start`);
    expect(start.request.body).toEqual({ alreadyHeld: true });
    start.flush({ ...recording, id: 'x2', runningSince: null });
    await arrivedAt(page, '/iep/sessions/x2');
  });
});

describe('a group that is open already', () => {
  const both = started.sessions.map((s) => ({ ...s, missing: null }));

  it('leads to its board, which the week of the teacher knows', async () => {
    const page = await open(dayWith([], { running: both }));
    expect(await page.answerWeek(weekWith({ x1: 'g1', x2: 'g1' }))).toBe('2026-04-07');
    expect(page.link('iep.today.record')!.getAttribute('href')).toBe('/iep/groups/g1');
    // It is known from now on.
    document.dispatchEvent(new Event('visibilitychange'));
    await page.answer(dayWith([], { running: both }));
    page.http.expectNone((r) => r.url === WEEK);
  });

  it('leads to each session while nobody can say which group it is', async () => {
    const page = await open(dayWith([], { running: both }));
    await page.answerWeek(null);
    const links = [...page.el.querySelectorAll('.ways a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/iep/sessions/x1',
      '/iep/sessions/x2',
    ]);
    expect(words(links[1])).toBe('iep.today.record · Reem');
  });

  it('is one line when it was left open too long, apart from other sessions', async () => {
    const other = open1(member(5, 'Huda'), true);
    const page = await open(
      dayWith([], { leftOpen: [open1(omar, true), other, open1(reem, true)] }),
    );
    const week = weekWith({ x1: 'g1', x2: 'g1' });
    await page.answerWeek(week);
    const links = [...page.el.querySelectorAll('.alert a')];
    expect(links.map((a) => [words(a), a.getAttribute('href')])).toEqual([
      ['Omar and Reem · iep.group.title', '/iep/groups/g1'],
      ['Huda · Speech therapy', '/iep/sessions/x5'],
    ]);
  });
});

describe('a group in "My week"', () => {
  it('is said on each of its sessions, with whom', async () => {
    const page = await openIep('/iep/my-week');
    page.http.expectOne((r) => r.url === WEEK).flush(weekWith({ x1: 'g1', x2: 'g1' }));
    await page.render();
    const sessions = [...page.el.querySelectorAll('.session')].map(words);
    expect(sessions[0]).toContain('iep.group.with Reem');
    expect(sessions[1]).toContain('iep.group.with Omar');
  });
});
