import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { MyStudentSessions, SessionNeedingAction } from './data-access/session-models';
import { API, IEP, answerTeam, openIep, openPlan } from './testing/open-iep';
import { mona, sara } from './testing/iep-data';
import {
  dayWith,
  mine,
  noDay,
  pageOf,
  recording,
  session,
  week,
  withSessions,
} from './testing/session-data';
import { arrivedAt } from './testing/page-actions';

const MINE = `${API}/sessions/mine`;
const NEEDING_ACTION = `${MINE}/needing-action`;
const TODAY = `${MINE}/today`;
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
type Opened = Awaited<ReturnType<typeof openIep>>;

const answer = async (p: Opened, students: MyStudentSessions[], totalCount = students.length) => {
  const asked = p.http.expectOne((r) => r.url === MINE);
  asked.flush(pageOf(students, totalCount));
  await p.render();
  return asked.request.params.toString();
};
const answerAction = async (
  p: Opened,
  items: SessionNeedingAction[],
  totalCount = items.length,
) => {
  const asked = p.http.expectOne((r) => r.url === NEEDING_ACTION);
  asked.flush(pageOf(items, totalCount));
  await p.render();
  return asked.request.params.toString();
};
const action = (p: Opened) => p.el.querySelector('app-sessions-needing-action')!;
const running: SessionNeedingAction = {
  student: mine.student,
  session: session(4, { status: 'Draft', heldDate: '2026-04-07', isMine: true, canRecord: true }),
  runningSince: '2026-04-07T07:30:00Z',
  isLeftOpenTooLong: false,
  missing: null,
};
const incomplete: SessionNeedingAction = {
  ...running,
  session: session(5, { status: 'Incomplete', isMine: true, canRecord: true }),
  runningSince: null,
  missing: ['HeldDate', 'ActualMinutes'],
};
const omar: MyStudentSessions = {
  ...mine,
  iepId: 'i2',
  student: { ...mine.student, id: 's2', fullNameAr: 'عمر', fullNameEn: null },
  withoutDay: 0,
  withDay: 0,
  next: [],
};

/** Tuesday 7 April 2026. */
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('"My sessions" of a care team member', () => {
  it('has each student with how many sessions are theirs, those without a day, and the next ones', async () => {
    const page = await openIep('/iep/sessions');
    expect(words(page.el)).toContain('common.loading');
    expect(await answer(page, [mine, omar])).toBe('page=1&pageSize=20');
    const [reem, other] = [...page.el.querySelectorAll('.card')];
    expect(reem.querySelector('h2 bdi')!.textContent).toBe('Reem');
    expect(words(reem)).toContain('iep.mySessions.sessions.other 24');
    expect(words(reem)).toContain('iep.mySessions.withoutDay 20');
    const [next, earlier] = [...reem.querySelectorAll('ul')].map(words);
    expect(next).toContain('Thursday 09/04/2026');
    expect(next).toContain('Speech therapy');
    expect(next).toContain('iep.sessions.number 3 24 · 45 minutes');
    // The one whose day has passed stands apart.
    expect(earlier).toContain('Wednesday 01/04/2026');
    expect([...reem.querySelectorAll('h3')].map(words)).toEqual([
      'iep.mySessions.next',
      'iep.mySessions.earlier',
    ]);
    // Two of the four with a day are not in the answer.
    expect(words(reem)).toContain('iep.mySessions.moreOnIep 2');
    expect(words(other)).toContain('عمر');
    expect(words(other)).not.toContain('iep.mySessions.withoutDay');
    expect(other.querySelectorAll('h3')).toHaveLength(0);
    expect(page.el.textContent).not.toMatch(/\d:\d/);
  });

  it('leads from the name to the sessions on the page of the IEP, which get the focus', async () => {
    const page = await openIep('/iep/sessions');
    await answer(page, [mine]);
    const link = page.el.querySelector<HTMLAnchorElement>('h2 a')!;
    expect(link.getAttribute('href')).toBe('/iep/ieps/i1#sessions-title');
    await page.router.navigateByUrl(link.getAttribute('href')!);
    await page.render();
    page.http.expectOne(IEP).flush(withSessions);
    await answerTeam(page);
    page.http.expectOne((r) => r.url === `${IEP}/sessions`).flush(week);
    await page.render();
    expect(document.activeElement!.id).toBe('sessions-title');
  });

  it('comes in pages', async () => {
    const page = await openIep('/iep/sessions');
    await answer(page, [mine], 2);
    await page.click(page.button('iep.mySessions.more'));
    expect(await answer(page, [mine, omar], 2)).toBe('page=2&pageSize=20');
    expect(page.el.querySelectorAll('.card')).toHaveLength(2);
    expect(page.button('iep.mySessions.more')).toBeUndefined();
  });

  it('says when something will be there while it is empty', async () => {
    const page = await openIep('/iep/sessions');
    await answer(page, []);
    expect([...page.el.querySelectorAll('.card p')].map(words)).toEqual([
      'iep.mySessions.empty',
      'iep.mySessions.emptyHint',
    ]);
  });

  it('can be tried again, and does not look empty meanwhile', async () => {
    const page = await openIep('/iep/sessions');
    page.http
      .expectOne((r) => r.url === MINE)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.el.textContent).not.toContain('iep.mySessions.empty');
    await page.click(page.button('common.retry'));
    await answer(page, [mine]);
    expect(page.el.querySelectorAll('.card')).toHaveLength(1);
  });
});

describe('what needs action from a care team member', () => {
  it('stands first, each with its status, what is missing, and the way to its page', async () => {
    const page = await openIep('/iep/sessions');
    expect(await answerAction(page, [running, incomplete])).toBe('page=1&pageSize=20');
    await answer(page, [mine]);
    const [first, second] = [...action(page).querySelectorAll('li')];
    expect(words(first)).toContain('Reem');
    expect(words(first)).toContain('iep.sessions.statuses.Draft');
    expect(words(first)).toContain('iep.record.running');
    expect(words(first)).toContain('07/04/2026');
    expect(first.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x4');
    expect(words(second)).toContain('iep.sessions.statuses.Incomplete');
    expect(words(second)).not.toContain('iep.record.running');
    expect(words(second)).toContain('iep.record.gaps.HeldDate and iep.record.gaps.ActualMinutes');
    expect(page.el.querySelector('.card')!.contains(first)).toBe(true);
  });

  it('begins with those whose day has passed, which lead to the page where they are started or not held', async () => {
    const past: SessionNeedingAction = {
      ...running,
      session: session(2, {
        ...{ plannedDate: '2026-04-01', needsRecording: true, isMine: true, canStart: true },
        ...{ provider: sara, substitute: mona, canMarkNotHeld: true },
      }),
      runningSince: null,
    };
    const page = await openIep('/iep/sessions');
    await answerAction(page, [past, running]);
    const [first, second] = [...action(page).querySelectorAll('li')];
    expect(words(first)).toContain('iep.sessions.marks.needsRecording');
    expect(words(first)).toContain('iep.sessions.plannedDate: 01/04/2026');
    expect(words(first)).toContain('iep.sessions.inPlaceOf \u2068Sara\u2069');
    expect(first.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x2');
    expect(words(second)).not.toContain('iep.sessions.marks');
    expect(words(second)).not.toContain('iep.sessions.inPlaceOf');
  });

  it('marks one that is left open too long, and does not say that it runs', async () => {
    const page = await openIep('/iep/sessions');
    await answerAction(page, [{ ...running, isLeftOpenTooLong: true }]);
    expect(words(action(page))).toContain('iep.record.leftOpenTooLong.title');
    expect(words(action(page))).not.toContain('iep.record.running');
  });

  it('comes in pages, is not there when it is empty, and says when it could not be read', async () => {
    const page = await openIep('/iep/sessions');
    await answer(page, [mine]);
    page.http
      .expectOne((r) => r.url === NEEDING_ACTION)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.el.querySelectorAll('h2 a')).toHaveLength(1);
    await page.click(page.button('common.retry'));
    await answerAction(page, [running], 2);
    await page.click(page.button('iep.sessions.more'));
    expect(await answerAction(page, [incomplete], 2)).toBe('page=2&pageSize=20');
    expect(action(page).querySelectorAll('li')).toHaveLength(2);
    expect(page.button('iep.sessions.more')).toBeUndefined();

    TestBed.resetTestingModule();
    const other = await openIep('/iep/sessions');
    await answerAction(other, []);
    expect(words(action(other))).toBe('');
  });
});

describe('the start of a session from "My sessions"', () => {
  const [coming] = mine.next;
  const student: MyStudentSessions = {
    ...mine,
    next: [{ ...coming, canStart: true }],
    nextWithoutDay: [session(7, { isMine: true, canStart: true })],
  };
  const open = async () => {
    const page = await openIep('/iep/sessions');
    await answerAction(page, []);
    await answer(page, [student]);
    return page;
  };

  it('says of one that is held as a substitute for whom', async () => {
    const page = await openIep('/iep/sessions');
    const [next] = mine.next;
    const held = { ...next, provider: sara, substitute: mona, canStart: true };
    await answer(page, [{ ...mine, next: [held] }]);
    expect(words(page.el.querySelector('.card li'))).toContain(
      'iep.sessions.inPlaceOf \u2068Sara\u2069',
    );
  });

  it('is on each that has a day, and on the next without one, and the session then fills the page', async () => {
    const page = await open();
    expect([...page.el.querySelectorAll('h3')].map(words)).toEqual([
      'iep.mySessions.next',
      'iep.mySessions.nextWithoutDay',
    ]);
    const [, withoutDay] = [...page.el.querySelectorAll<HTMLElement>('.start')];
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    await page.click(withoutDay);
    const start = page.http.expectOne(`${API}/sessions/x7/start`);
    expect(start.request.headers.get('If-Match')).toBe('"7"');
    expect(start.request.body).toBeNull();
    start.flush({ ...recording, id: 'x7' });
    await page.render();
    expect(refresh).toHaveBeenCalledWith(true);
    expect(words(document.activeElement)).toContain('iep.record.runningSince');
    expect(page.el.querySelector('h2 a')).toBeNull();
    await page.click(page.link('iep.today.record'));
    await arrivedAt(page, '/iep/sessions/x7');
    page.http.expectOne(`${API}/sessions/x7`).flush({ ...recording, id: 'x7' });
    await page.render();
    expect(page.el.querySelector('app-session-board')).not.toBeNull();
    expect(page.el.querySelector('.back')!.getAttribute('href')).toBe('/iep/sessions');
    expect(words(document.activeElement)).toContain('iep.record.runningSince');
  });

  it('opens the board at once of one that was held already, which does not run', async () => {
    const page = await openIep('/iep/sessions');
    const past = session(2, { plannedDate: '2026-04-01', canStart: true, canEnterAsHeld: true });
    await answer(page, [{ ...mine, next: [past] }]);
    await page.click(page.button('iep.record.alreadyHeld'));
    const entered = { ...recording, id: 'x2', runningSince: null, heldDate: '2026-04-01' };
    const start = page.http.expectOne(`${API}/sessions/x2/start`);
    expect(start.request.body).toEqual({ alreadyHeld: true });
    start.flush(entered);
    await arrivedAt(page, '/iep/sessions/x2');
    page.http.expectOne(`${API}/sessions/x2`).flush(entered);
    await page.render();
    expect(words(document.activeElement)).toBe('iep.record.savedForLater');
  });

  it('gives way to a session that runs already, and has both lists read again once that one ended', async () => {
    const page = await open();
    page.http.expectOne(TODAY).flush(dayWith([], { running: [{ ...running, groupId: null }] }));
    await page.render();
    expect(words(page.el.querySelector('h1'))).toBe('Reem');
    expect(page.el.querySelector('.start')).toBeNull();
    document.dispatchEvent(new Event('visibilitychange'));
    page.http.expectOne(TODAY).flush(noDay);
    await page.render();
    await answerAction(page, []);
    await answer(page, [student]);
    expect(page.el.querySelectorAll('.start')).toHaveLength(2);
  });

  it('says why it was refused, and reads both lists again', async () => {
    const page = await open();
    await page.click(page.el.querySelector<HTMLElement>('.start'));
    page.http
      .expectOne(`${API}/sessions/x3/start`)
      .flush({ code: 'iep.sessions.already_started' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    expect(words(page.el.querySelector('li [role=alert]'))).toBe(
      'iep.errors.sessions.already_started',
    );
    await answerAction(page, [running]);
    await answer(page, [{ ...student, next: [] }]);
    // Its place is gone, and the reason is not.
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'iep.errors.sessions.already_started',
    );
  });
});

it('the page of an IEP that is opened without that link keeps its place', async () => {
  const page = await openPlan(withSessions);
  expect(document.activeElement!.id).not.toBe('sessions-title');
  expect(page.el.querySelector('app-sessions-card')).not.toBeNull();
});
