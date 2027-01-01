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

const open1 = (one: typeof omar, isLeftOpenTooLong = false, groupId: string | null = null) => ({
  student: one.student,
  session: { ...one.session, status: 'Draft' as const, canRecord: true, canStart: false },
  ...{ runningSince: SINCE, isLeftOpenTooLong, groupId },
});
const started: SessionGroup = { id: 'g1', room: null, sessions: [open1(omar), open1(reem)] };
/** The week says of each session which group it is in. */
const weekWith = (groups: Record<string, string | null>) => ({
  ...{ today: '2026-04-07', startDate: '2026-04-05', endDate: '2026-04-09' },
  days: [
    {
      ...{ date: '2026-04-07', isSchoolDay: true, dayOffNameAr: null, dayOffNameEn: null },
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
  await answer(day);
  const openSheet = async () => {
    await page.click(page.button('Omar'));
    return dialog()!;
  };
  const inSheet = (text: string) => page.button(text, dialog()!);
  /** The part of the sheet that is about this student. */
  const of = (name: string) =>
    [...dialog()!.querySelectorAll('li')].find((li) => words(li)!.startsWith(name))!;
  return { ...page, answer, openSheet, inSheet, of };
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
    expect(words(page.el.querySelector('app-today li'))).toMatch(/iep\.group\.busy Omar$/);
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
      dayWith([], { running: [open1(omar, false, 'g1'), open1(reem, false, 'g1')] }),
    );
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
    // It is in the group, so it opens there.
    await arrivedAt(page, '/iep/groups/g1?session=x2');
  });

  it('names a student who joined while the details were open, when the start is refused', async () => {
    const page = await open(dayWith([groupOf('g1', [omar])]));
    await page.openSheet();
    document.dispatchEvent(new Event('visibilitychange'));
    await page.answer(dayWith([groupOf('g1', [omar, reem])]));
    await page.click(page.inSheet('iep.record.start'));
    page.http
      .expectOne(`${GROUP}/start`)
      .flush(...refusedWith('iep.sessions.active_only', 409, { studentId: 's-Reem' }));
    await page.render();
    await page.answer(dayWith([groupOf('g1', [omar, reem])]));
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe(
      'Reem iep.errors.sessions.active_only',
    );
  });
});

describe('a group that is open already', () => {
  const running = [open1(omar, false, 'g1'), open1(reem, false, 'g1')];

  it('leads to its board', async () => {
    const page = await open(dayWith([], { running }));
    expect(page.link('iep.today.record')!.getAttribute('href')).toBe('/iep/groups/g1');
  });

  it('leads to the tab of the only one that still runs', async () => {
    const page = await open(dayWith([], { running: [running[1]] }));
    expect(words(page.el.querySelector('h1'))).toBe('Reem');
    expect(page.link('iep.today.record')!.getAttribute('href')).toBe('/iep/groups/g1?session=x2');
  });

  it('is one line when it was left open too long, apart from other sessions', async () => {
    const late = (number: number, name: string, groupId: string | null) =>
      open1(member(number, name), true, groupId);
    const page = await open(
      dayWith([], {
        leftOpen: [
          ...[late(1, 'Omar', 'g1'), late(5, 'Huda', null)],
          ...[late(2, 'Reem', 'g1'), late(6, 'Lina', 'g2')],
        ],
      }),
    );
    const links = [...page.el.querySelectorAll('.alert a')];
    expect(links.map((a) => [words(a), a.getAttribute('href')])).toEqual([
      ['Omar and Reem · iep.group.title', '/iep/groups/g1'],
      ['Huda · Speech therapy', '/iep/sessions/x5'],
      ['Lina · iep.group.title', '/iep/groups/g2?session=x6'],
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
    // A Planned one is started, or marked, on its own page.
    expect(page.link('Omar')!.getAttribute('href')).toBe('/iep/sessions/x1');
  });

  it('leads to the board while a session of it is recorded', async () => {
    const page = await openIep('/iep/my-week');
    const week = weekWith({ x1: 'g1', x2: 'g1' });
    week.days[0].sessions[0].session = open1(omar).session;
    page.http.expectOne((r) => r.url === WEEK).flush(week);
    await page.render();
    expect(page.link('Omar')!.getAttribute('href')).toBe('/iep/groups/g1?session=x1');
  });
});
