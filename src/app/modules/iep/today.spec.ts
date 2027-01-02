import { TestBed } from '@angular/core/testing';
import { expectFocusOn, tryToClose } from '@shared/testing';
import { MyToday } from './data-access/today-models';
import { API, openIep } from './testing/open-iep';
import { refusedWith, words } from './testing/open-session';
import { arrivedAt, dialog, dialogGone } from './testing/page-actions';
import { dayWith, noDay, ofToday, recording, session } from './testing/session-data';

const TODAY = `${API}/sessions/mine/today`;
const NOW = new Date('2026-04-07T08:00:00Z');
const running = {
  ...{ student: recording.student, session: recording, groupId: null },
  ...{ runningSince: '2026-04-07T07:30:00Z', isLeftOpenTooLong: false },
};

type Opened = Awaited<ReturnType<typeof open>>;
async function open(day: MyToday) {
  const page = await openIep('/iep/today');
  const answer = async (now: MyToday) => {
    page.http.expectOne(TODAY).flush(now);
    await page.render();
  };
  await answer(day);
  return { ...page, answer };
}
const row = (p: Opened, name: string) => p.button(name)!;
const openSheet = async (p: Opened, name: string) => {
  await p.click(row(p, name));
  return dialog()!;
};
const inSheet = (p: Opened, text: string) => p.button(text, dialog()!);

/** Tuesday 7 April 2026. */
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
afterEach(() => {
  vi.useRealTimers();
  document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
});

describe('the Today list', () => {
  it('has only names under the number that is left: today, earlier days, and who or what is busy with the reason', async () => {
    const past = { plannedDate: '2026-04-01', needsRecording: true };
    const page = await open(
      dayWith([
        ofToday(1, 'Reem'),
        ofToday(2, 'Omar', { canStart: false }, { blockedBy: ['iep.sessions.teacher_busy'] }),
        ofToday(3, 'Huda', past),
        ofToday(4, 'Sami', { canStart: false }, { blockedBy: ['iep.sessions.student_busy'] }),
        ofToday(5, 'Lina', { canStart: false }, { blockedBy: ['iep.sessions.room_busy'] }),
      ]),
    );
    expect(words(page.el.querySelector('h2'))).toBe('iep.today.left.other 5');
    expect([...page.el.querySelectorAll('h3')].map(words)).toEqual([
      'iep.today.earlier',
      'iep.today.busy',
    ]);
    expect([...page.el.querySelectorAll('app-today li')].map(words)).toEqual([
      'Reem',
      'Omar',
      'Huda Wednesday 01/04/2026',
      expect.stringMatching(/^Sami ?iep\.errors\.sessions\.student_busy$/),
      expect.stringMatching(/^Lina ?iep\.errors\.sessions\.room_busy Blue$/),
    ]);
    expect(page.el.textContent).not.toContain('iep.record.start');
  });

  it('keeps those that are finished today in one closed row, out of the count', async () => {
    const done = [
      ofToday(1, 'Reem', { status: 'Complete' }),
      ofToday(2, 'Omar', { status: 'NotHeld' }),
    ];
    const page = await open(dayWith([ofToday(3, 'Huda')], { done }));
    expect(words(page.el.querySelector('h2'))).toBe('iep.today.left.one 1');
    const details = page.el.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(words(details.querySelector('summary'))).toBe('iep.today.done 2');
    expect(words(details)).toMatch(/Omar ?iep\.sessions\.statuses\.NotHeld/);
  });

  it('warns on top of a session that is left open too long, and leads to it', async () => {
    const page = await open(dayWith([], { leftOpen: [{ ...running, isLeftOpenTooLong: true }] }));
    const alert = page.el.querySelector('.alert')!;
    expect(words(alert)).toContain('iep.record.leftOpenTooLong.title');
    expect(alert.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x3');
    expect(page.el.querySelector('app-running-now')).toBeNull();
  });

  it('says that there is nothing for who holds no sessions, and can be tried again', async () => {
    const page = await openIep('/iep/today');
    page.http.expectOne(TODAY).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.el.textContent).not.toContain('iep.mySessions.empty');
    await page.click(page.button('common.retry'));
    page.http.expectOne(TODAY).flush(noDay);
    await page.render();
    expect(page.el.textContent).toContain('iep.mySessions.empty');
  });
});

describe('the details of a session in the Today list', () => {
  it('have what the list leaves out, and only the steps that the API allows', async () => {
    const page = await open(
      dayWith([
        ofToday(1, 'Reem', { plannedDate: '2026-04-01', needsRecording: true }),
        ofToday(2, 'Omar', { canEnterAsHeld: false, canMarkNotHeld: false }, { room: null }),
      ]),
    );
    const sheet = await openSheet(page, 'Reem');
    for (const text of ['Speech therapy', '45 minutes', 'Blue', 'Wednesday 01/04/2026']) {
      expect(words(sheet)).toContain(text);
    }
    expect(inSheet(page, 'iep.record.start')).toBeDefined();
    expect(inSheet(page, 'iep.record.alreadyHeld')).toBeDefined();
    expect(inSheet(page, 'iep.record.notHeld.open')).toBeDefined();
    await page.click(inSheet(page, 'common.close'));
    await dialogGone(page);
    expect(document.activeElement).toBe(row(page, 'Reem'));

    const other = await openSheet(page, 'Omar');
    expect(words(other)).toContain('iep.classSchedule.noRoom');
    expect(words(other)).not.toContain('iep.sessions.plannedDate');
    expect(inSheet(page, 'iep.record.alreadyHeld')).toBeUndefined();
    expect(inSheet(page, 'iep.record.notHeld.open')).toBeUndefined();
  });

  it('start the session, which then fills the page with one way: to its board', async () => {
    const page = await open(dayWith([ofToday(3, 'Reem'), ofToday(1, 'Omar')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.start'));
    const start = page.http.expectOne(`${API}/sessions/x3/start`);
    expect(start.request.headers.get('If-Match')).toBe('"3"');
    tryToClose();
    await page.render();
    expect(dialog()).not.toBeNull();
    start.flush(recording);
    await page.render();
    await dialogGone(page);
    await page.answer(dayWith([ofToday(1, 'Omar')], { running: [running] }));
    expect(words(page.el.querySelector('h1'))).toBe('Reem');
    expect(words(page.el.querySelector('header p'))).toBe('Speech therapy');
    expect(words(document.activeElement)).toBe('iep.record.runningSince 10:30');
    expect(page.el.querySelectorAll('a, button')).toHaveLength(1);
    await page.click(page.link('iep.today.record'));
    await arrivedAt(page, '/iep/sessions/x3');
    page.http.expectOne(`${API}/sessions/x3`).flush(recording);
    await page.render();
    expect(page.el.querySelector('.back')!.getAttribute('href')).toBe('/iep/today');
  });

  it('open the board at once of one that was held already', async () => {
    const page = await open(dayWith([ofToday(3, 'Reem')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.alreadyHeld'));
    const start = page.http.expectOne(`${API}/sessions/x3/start`);
    expect(start.request.body).toEqual({ alreadyHeld: true });
    start.flush({ ...recording, runningSince: null });
    await arrivedAt(page, '/iep/sessions/x3');
  });

  it('say why a start was refused, with the way to the other session, and follow the list that is read again', async () => {
    const page = await open(dayWith([ofToday(1, 'Reem')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.start'));
    page.http
      .expectOne(`${API}/sessions/x1/start`)
      .flush(...refusedWith('iep.sessions.student_busy', 409, { runningSessionId: 'x9' }));
    await page.render();
    await page.answer(
      dayWith([
        ofToday(1, 'Reem', { canStart: false }, { blockedBy: ['iep.sessions.student_busy'] }),
      ]),
    );
    const alerts = dialog()!.querySelectorAll('[role=alert]');
    expect(alerts).toHaveLength(1);
    expect(words(alerts[0])).toContain('iep.errors.sessions.student_busy');
    expect(alerts[0].querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x9');
    expect(inSheet(page, 'iep.record.start')).toBeUndefined();
    expect(words(page.el.querySelector('h3'))).toBe('iep.today.busy');
  });

  it('of one that is busy give the reason and no start, and look whether it is free by now', async () => {
    const page = await open(
      dayWith([ofToday(1, 'Reem', { canStart: false }, { blockedBy: ['iep.sessions.room_busy'] })]),
    );
    const sheet = await openSheet(page, 'Reem');
    expect(words(sheet.querySelector('[role=alert]'))).toBe('iep.errors.sessions.room_busy Blue');
    expect(inSheet(page, 'iep.record.start')).toBeUndefined();
    await page.answer(dayWith([ofToday(1, 'Reem')]));
    expect(sheet.querySelector('[role=alert]')).toBeNull();
    expect(inSheet(page, 'iep.record.start')).toBeDefined();
  });

  it('forget a refusal once the list was read again and nobody is busy any more', async () => {
    const page = await open(dayWith([ofToday(1, 'Reem')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.start'));
    page.http
      .expectOne(`${API}/sessions/x1/start`)
      .flush(...refusedWith('iep.sessions.student_busy'));
    await page.render();
    await page.answer(
      dayWith([
        ofToday(1, 'Reem', { canStart: false }, { blockedBy: ['iep.sessions.student_busy'] }),
      ]),
    );
    expect(dialog()!.querySelector('[role=alert]')).not.toBeNull();
    document.dispatchEvent(new Event('visibilitychange'));
    await page.answer(dayWith([ofToday(1, 'Reem')]));
    expect(dialog()!.querySelector('[role=alert]')).toBeNull();
    expect(inSheet(page, 'iep.record.start')).toBeDefined();
  });

  it('close the form of one that left the list meanwhile, so that Escape works again', async () => {
    const page = await open(dayWith([ofToday(1, 'Reem')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.notHeld.open'));
    await page.click(dialog()!.querySelector<HTMLElement>('mat-radio-button input'));
    await page.click(inSheet(page, 'iep.record.notHeld.send'));
    page.http
      .expectOne(`${API}/sessions/x1/not-held`)
      .flush(...refusedWith('iep.sessions.not_planned'));
    await page.render();
    await page.answer(dayWith([]));
    expect(dialog()!.querySelector('app-not-held-form')).toBeNull();
    // The list says nothing of this reason, so it stays.
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.errors.sessions.not_planned');
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await page.render();
    await dialogGone(page);
  });

  it('mark it as not held, which takes it out of the list', async () => {
    const page = await open(dayWith([ofToday(1, 'Reem')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.notHeld.open'));
    await page.click(dialog()!.querySelector<HTMLElement>('mat-radio-button input'));
    await page.click(inSheet(page, 'iep.record.notHeld.send'));
    const sent = page.http.expectOne(`${API}/sessions/x1/not-held`);
    expect(sent.request.body).toEqual({ reason: 'StudentAbsent', text: null });
    sent.flush({ ...recording, status: 'NotHeld', runningSince: null });
    await page.render();
    await page.answer(dayWith([], { done: [ofToday(1, 'Reem', { status: 'NotHeld' })] }));
    await dialogGone(page);
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
  });
});

describe('the focus in the Today list', () => {
  const seenAgain = () => document.dispatchEvent(new Event('visibilitychange'));

  it('stays on a session that is busy once the list is read again', async () => {
    const page = await open(dayWith([ofToday(1, 'Reem'), ofToday(2, 'Omar')]));
    row(page, 'Reem').focus();
    seenAgain();
    await page.answer(
      dayWith([
        ofToday(2, 'Omar'),
        ofToday(1, 'Reem', { canStart: false }, { blockedBy: ['iep.sessions.student_busy'] }),
      ]),
    );
    expectFocusOn('Reem');
  });

  it('goes to the next session when the one of the open details has left the list', async () => {
    const page = await open(dayWith([ofToday(3, 'Huda'), ofToday(1, 'Reem'), ofToday(2, 'Omar')]));
    await openSheet(page, 'Reem');
    seenAgain();
    await page.answer(dayWith([ofToday(3, 'Huda'), ofToday(2, 'Omar')]));
    await page.click(inSheet(page, 'common.close'));
    await dialogGone(page);
    expectFocusOn('Omar');
  });

  it('goes to the next session when the list is read again after the details have closed', async () => {
    const page = await open(dayWith([ofToday(3, 'Huda'), ofToday(1, 'Reem'), ofToday(2, 'Omar')]));
    await openSheet(page, 'Reem');
    await page.click(inSheet(page, 'iep.record.notHeld.open'));
    await page.click(dialog()!.querySelector<HTMLElement>('mat-radio-button input'));
    await page.click(inSheet(page, 'iep.record.notHeld.send'));
    page.http
      .expectOne(`${API}/sessions/x1/not-held`)
      .flush({ ...recording, status: 'NotHeld', runningSince: null });
    await dialogGone(page);
    expectFocusOn('Reem');
    await page.answer(dayWith([ofToday(3, 'Huda'), ofToday(2, 'Omar')]));
    expectFocusOn('Omar');
  });
});

describe('a session that runs', () => {
  it('fills the page also when it was started on another device', async () => {
    const page = await open(dayWith([ofToday(1, 'Omar')]));
    document.dispatchEvent(new Event('visibilitychange'));
    await page.answer(dayWith([ofToday(1, 'Omar')], { running: [running] }));
    expect(page.el.querySelector('app-running-now')).not.toBeNull();
    expect(page.el.textContent).not.toContain('Omar');
  });

  it('gives the page back at twice its length, when the API no longer says that it runs', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({
      ...{ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true },
    });
    const page = await open(dayWith([ofToday(1, 'Omar')], { running: [running] }));
    // It is 45 minutes long and began half an hour ago, so an hour is left.
    await vi.advanceTimersByTimeAsync(59 * 60_000);
    page.http.expectNone(TODAY);
    await vi.advanceTimersByTimeAsync(60_000);
    await page.answer(
      dayWith([ofToday(1, 'Omar')], { leftOpen: [{ ...running, isLeftOpenTooLong: true }] }),
    );
    expect(page.el.querySelector('app-running-now')).toBeNull();
    expect(words(page.el.querySelector('.alert'))).toContain('iep.record.leftOpenTooLong.title');
  });
});

describe('"My week"', () => {
  const WEEK = `${API}/sessions/mine/week`;
  const day = (date: string, extra: object = {}) => ({
    ...{ date, isSchoolDay: true, dayOffNameAr: null, dayOffNameEn: null, sessions: [] },
    ...extra,
  });
  const { student } = recording;
  const week = {
    ...{ today: '2026-04-07', startDate: '2026-04-05', endDate: '2026-04-09' },
    days: [
      day('2026-04-05', {
        sessions: [
          {
            ...{ student, position: 1, room: { id: 'r1', name: 'Blue' }, groupId: null },
            session: session(1, { status: 'Complete' }),
          },
          { student, position: 2, room: null, groupId: null, session: session(2) },
        ],
      }),
      day('2026-04-06'),
      day('2026-04-07'),
      day('2026-04-08', { dayOffNameAr: 'يوم التأسيس', dayOffNameEn: 'Founding day' }),
      day('2026-04-09'),
    ],
  };
  const answer = async (p: Awaited<ReturnType<typeof openIep>>, body: object = week) => {
    const asked = p.http.expectOne((r) => r.url === WEEK);
    asked.flush(body);
    await p.render();
    return asked.request.params.get('week');
  };

  it('has each day with its sessions by position, their service, Room and status, and says what is off', async () => {
    const page = await openIep('/iep/my-week');
    expect(await answer(page)).toBeNull();
    expect(words(page.el.querySelector('h2'))).toBe(
      'iep.sessions.week.dates 05/04/2026 09/04/2026',
    );
    const days = [...page.el.querySelectorAll('.day')];
    expect([...days[0].querySelectorAll('.session')].map(words)).toEqual([
      expect.stringMatching(/^1 ?Reem ?Speech therapy ?Blue ?iep\.sessions\.statuses\.Complete$/),
      expect.stringMatching(
        /^2 ?Reem ?Speech therapy ?iep\.classSchedule\.noRoom ?iep\.sessions\.statuses\.Planned$/,
      ),
    ]);
    expect(days[0].querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x1');
    expect(words(days[1])).toContain('iep.sessions.week.none');
    expect(words(days[2].querySelector('[aria-current=date]'))).toContain('Tuesday 7 April');
    expect(words(days[3])).toContain('iep.sessions.week.dayOff: Founding day');
  });

  it('keeps the week in the address when it is turned', async () => {
    const page = await openIep('/iep/my-week');
    await answer(page);
    await page.click(page.button('iep.sessions.week.next'));
    expect(page.router.url).toBe('/iep/my-week?week=2026-04-12');
    // A second tap counts before the first week is there.
    await page.click(page.button('iep.sessions.week.next'));
    expect(page.router.url).toBe('/iep/my-week?week=2026-04-19');
    page.http.match((r) => r.url === WEEK && r.params.get('week') === '2026-04-12');
    expect(await answer(page)).toBe('2026-04-19');
    await page.click(page.button('iep.sessions.week.now'));
    expect(page.router.url).toBe('/iep/my-week');
  });

  it('opens from the address that the messages about the Class Schedule have', async () => {
    const page = await openIep('/iep/sessions?week=2026-04-12');
    expect(page.router.url).toBe('/iep/my-week?week=2026-04-12');
    expect(await answer(page)).toBe('2026-04-12');
    TestBed.resetTestingModule();
    const other = await openIep('/iep/my-week');
    await answer(other, { today: null, startDate: null, endDate: null, days: [] });
    expect(other.el.textContent).toContain('iep.mySessions.empty');
  });
});
