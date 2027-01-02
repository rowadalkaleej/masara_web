import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { Iep } from './data-access/models';
import { IepSession, IepSessionWeek } from './data-access/session-models';
import { activated, completed, readOnly, sara, started } from './testing/iep-data';
import { CONFLICT, HISTORY, IEP, openPlan } from './testing/open-iep';
import { Opened, dialog, dialogGone, typeIn } from './testing/page-actions';
import { counts, emptyWeek, pageOf, session, week, withSessions } from './testing/session-data';

const WEEK = `${IEP}/sessions`;
const UNDATED = `${IEP}/session-services/v1/sessions/undated`;
const dayOf = (id: string) => `/api/v1/iep/sessions/${id}/planned-date`;

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const card = (p: Opened) => p.el.querySelector<HTMLElement>('app-sessions-card')!;
const days = (p: Opened) => [...card(p).querySelectorAll<HTMLElement>('.day')];
const inList = (p: Opened) => [
  ...card(p).querySelectorAll<HTMLElement>('.undated app-session-item'),
];
const title = (p: Opened) => words(card(p).querySelector('.week h3'));
const isOff = (button: HTMLButtonElement | undefined) =>
  button!.disabled || button!.getAttribute('aria-disabled') === 'true';

/** Answers the request for a week, and says which day it asked for. */
async function answerWeek(p: Opened, answer: IepSessionWeek): Promise<string | null> {
  const asked = p.http.expectOne((r) => r.url === WEEK);
  asked.flush(answer);
  await p.render();
  return asked.request.params.get('week');
}
async function open(answer: IepSessionWeek = week, iep: Iep = withSessions) {
  const page = await openPlan(iep);
  expect(await answerWeek(page, answer)).toBeNull();
  return page;
}
const answerList = async (p: Opened, items: IepSession[], totalCount = items.length) => {
  p.http.expectOne((r) => r.url === UNDATED).flush(pageOf(items, totalCount));
  await p.render();
};
async function openList(items: IepSession[], totalCount = items.length) {
  const page = await open();
  await page.click(page.button('iep.sessions.undated.count', card(page)));
  await answerList(page, items, totalCount);
  return page;
}
const setDay = async (p: Opened, item: HTMLElement, id: string, value: string) => {
  await p.click(p.button('iep.sessions.', item));
  await typeIn(p, `planned-date-${id}`, value);
  await p.click(p.button('common.save', item));
};

/** Tuesday 7 April 2026, in Riyadh too. */
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('the week of the sessions on the page of an IEP', () => {
  it('has each day with its sessions, by service, number, provider and length, and no clock time', async () => {
    const own = session(1, { plannedDate: '2026-04-06', isMine: true });
    const page = await open({
      ...week,
      days: week.days.map((d) => (d.sessions.length ? { ...d, sessions: [own] } : d)),
    });
    expect(title(page)).toContain('05/04/2026');
    expect(title(page)).toContain('09/04/2026');
    const [sunday, monday, , wednesday] = days(page);
    expect(words(sunday.querySelector('h4'))).toMatch(/^Sunday,? 5 April$/);
    expect(words(sunday)).toContain('iep.sessions.week.none');
    for (const text of [
      'Speech therapy',
      'iep.sessions.number 1 24',
      'Mona · 45 minutes',
      'iep.sessions.mine',
    ]) {
      expect(words(monday)).toContain(text);
    }
    // The name of the day off is what a person typed.
    expect(wednesday.querySelector('bdi')!.textContent).toBe('Founding day');
    expect(words(wednesday)).not.toContain('iep.sessions.week.none');
    expect(card(page).textContent).not.toMatch(/\d:\d/);
  });

  it('leads from each session to its page, with its status and another day on which it was held', async () => {
    const [sunday, monday, ...rest] = week.days;
    const page = await open({
      ...week,
      days: [
        {
          ...sunday,
          sessions: [session(4, { plannedDate: '2026-04-05', heldDate: '2026-04-05' })],
        },
        {
          ...monday,
          sessions: [
            session(1, { plannedDate: '2026-04-06', heldDate: '2026-04-07', status: 'Complete' }),
          ],
        },
        ...rest,
      ],
    });
    const [same, other] = [...card(page).querySelectorAll('.days app-session-item')];
    expect(same.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x4');
    expect(words(same)).not.toContain('iep.sessions.statuses');
    expect(words(same)).not.toContain('iep.record.heldDate');
    expect(words(other)).toContain('iep.sessions.statuses.Complete');
    expect(words(other)).toContain('iep.record.heldDate: 07/04/2026');
  });

  it('has one mark at most beside the status, that of what matters most', async () => {
    const at = '2026-04-07T08:00:00Z';
    const planned = { plannedDate: '2026-04-06' };
    const late = { status: 'Complete', isEnteredLate: true, substitute: sara } as const;
    const sessions = [
      session(1, {
        ...planned,
        status: 'NotHeld',
        notHeld: { reason: 'StaffAbsent', text: null, by: sara, at },
        substitute: sara,
      }),
      session(2, { ...planned, needsRecording: true, substitute: sara }),
      session(3, { ...late, hasWaitingChange: true }),
      session(4, late),
      session(5, { ...planned, substitute: sara }),
      session(6, { ...planned, status: 'Draft', isUnfinished: true }),
      session(7, planned),
    ];
    const page = await open({
      ...week,
      days: week.days.map((d) => (d.sessions.length ? { ...d, sessions } : d)),
    });
    const marks = [...card(page).querySelectorAll('app-session-mark')];
    expect(marks.map((mark) => [...mark.children].map(words).join(' '))).toEqual([
      'iep.sessions.statuses.NotHeld iep.sessions.notHeld.StaffAbsent',
      'iep.sessions.marks.needsRecording',
      'iep.sessions.statuses.Complete iep.sessions.marks.waitingChange',
      'iep.sessions.statuses.Complete iep.sessions.marks.enteredLate',
      'iep.sessions.marks.substitute \u2068Sara\u2069',
      'iep.sessions.statuses.Draft iep.sessions.marks.unfinished',
      '',
    ]);
    const labels = (tone: string) =>
      [...card(page).querySelectorAll(`app-session-mark > app-tag .tag-${tone}`)].map(words);
    expect(labels('waiting')).toEqual([
      'iep.sessions.marks.needsRecording',
      'iep.sessions.marks.waitingChange',
    ]);
    expect(labels('neutral')).toEqual(['iep.sessions.marks.enteredLate']);
  });

  it('says of each service how many are held of its total', async () => {
    const page = await open({ ...week, services: [{ ...counts, held: 18 }] });
    expect(words(card(page).querySelector('.service'))).toContain('iep.sessions.held 18 24');
  });

  it('leads whoever may decide to each session with a change that waits, whatever the week', async () => {
    const waitingChanges = [
      {
        ...{ sessionId: 'x9', changeId: 'c1', service: counts.service, number: 9 },
        ...{ heldDate: '2026-03-20', by: sara, at: '2026-04-07T08:00:00Z', isOfFile: false },
      },
    ];
    const page = await open({ ...week, waitingChanges });
    const list = card(page).querySelector('.to-decide')!;
    expect(list.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x9');
    expect(words(list)).toContain('Speech therapy');
    expect(words(list)!.replace(/[\u2066-\u2069]/g, '')).toContain(
      'iep.sessions.toDecide.by 20/03/2026 Sara',
    );
    TestBed.resetTestingModule();
    const reader = await open({ ...week, waitingChanges }, readOnly(withSessions));
    expect(card(reader).querySelector('.to-decide')).toBeNull();
    TestBed.resetTestingModule();
    const none = await open();
    expect(card(none).querySelector('.to-decide')).toBeNull();
  });

  it('leads there also to a file that is to go, of a session that can have no held date', async () => {
    const waiting = {
      ...{ sessionId: 'x9', changeId: 'm1', service: counts.service, number: 9 },
      ...{ heldDate: null, by: sara, at: '2026-04-07T08:00:00Z', isOfFile: true },
    };
    const page = await open({ ...week, waitingChanges: [waiting] });
    const list = card(page).querySelector('.to-decide')!;
    expect(list.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions/x9');
    expect(words(list)).toContain('iep.sessions.toDecide.file');
    expect(words(list)).toContain('iep.sessions.toDecide.byNoDay');
  });

  it('is not there on a Draft, nor on one that was cancelled as a Draft', async () => {
    for (const iep of [started, { ...completed, status: 'Cancelled' as const, startDate: null }]) {
      const page = await openPlan(iep);
      expect(card(page)).toBeNull();
      page.http.expectNone((r) => r.url === WEEK);
      TestBed.resetTestingModule();
    }
  });

  it('loads by itself, and can be tried again while the rest of the page stands', async () => {
    const page = await openPlan(withSessions);
    expect(words(card(page))).toContain('common.loading');
    expect(page.el.querySelector('app-session-service-item')).not.toBeNull();
    page.http
      .expectOne((r) => r.url === WEEK)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(card(page).querySelector('[role=alert]')).not.toBeNull();
    await page.click(page.button('common.retry', card(page)));
    await answerWeek(page, week);
    expect(card(page).querySelector('[role=alert]')).toBeNull();
    expect(days(page)).toHaveLength(5);
  });

  it('turns to the next and the previous week, and shows the one that the API gives', async () => {
    const page = await open();
    const press = (key: string) => page.click(page.button(`iep.sessions.week.${key}`, card(page)));
    const now = page.button('iep.sessions.week.now', card(page))!;
    expect(isOff(now)).toBe(true);
    expect(document.getElementById(now.getAttribute('aria-describedby')!)!.textContent).toBe(
      'iep.sessions.week.isNow',
    );
    await press('next');
    expect(await answerWeek(page, emptyWeek('2026-04-12'))).toBe('2026-04-12');
    expect(title(page)).toContain('12/04/2026');
    await press('previous');
    // Another one than was asked for.
    expect(await answerWeek(page, emptyWeek('2026-03-29'))).toBe('2026-04-05');
    expect(title(page)).toContain('29/03/2026');
    await press('now');
    expect(await answerWeek(page, week)).toBeNull();
    expect(title(page)).toContain('05/04/2026');
  });

  it.each([
    // The IEP begins on Thursday 12 March, and its grace period ends on Thursday 2 July.
    ['the first', '2026-03-08', true, false],
    ['the second', '2026-03-15', false, false],
    ['the last but one', '2026-06-21', false, false],
    ['the last', '2026-06-28', false, true],
  ])('has the buttons off before the first and after the last week: %s', async (_, start, a, b) => {
    const none = { ...counts, withDay: 0, withoutDay: 24 };
    const page = await open({ ...emptyWeek(start), services: [none] });
    expect(isOff(page.button('iep.sessions.week.previous', card(page)))).toBe(a);
    expect(isOff(page.button('iep.sessions.week.next', card(page)))).toBe(b);
    // A button that is off says why.
    const reasonOf = (key: string) =>
      document.getElementById(
        page.button(`iep.sessions.week.${key}`, card(page))!.getAttribute('aria-describedby') ?? '',
      )?.textContent;
    expect(reasonOf('previous')).toBe(a ? 'iep.sessions.week.isFirst' : undefined);
    expect(reasonOf('next')).toBe(b ? 'iep.sessions.week.isLast' : undefined);
    if (b) {
      await page.click(page.button('iep.sessions.week.next', card(page)));
      page.http.expectNone((r) => r.url === WEEK);
    }
  });

  it('has the week of a session that stands after the last day that is allowed now', async () => {
    // The IEP ended later once, so session 1 can have a day that no longer fits.
    const page = await open(emptyWeek('2026-06-28'));
    expect(isOff(page.button('iep.sessions.week.next', card(page)))).toBe(true);
    expect(await answerWeek(page, emptyWeek('2026-07-05'))).toBe('2026-07-05');
    // It was only looked for.
    expect(title(page)).toContain('28/06/2026');
    expect(isOff(page.button('iep.sessions.week.next', card(page)))).toBe(false);
  });

  it('has a weekend day before the school days when a session stands on it', async () => {
    const saturday = {
      date: '2026-04-04',
      isSchoolDay: false,
      dayOffNameAr: null,
      dayOffNameEn: null,
      sessions: [session(9, { plannedDate: '2026-04-04' })],
    };
    const page = await open({ ...week, days: [saturday, ...week.days] });
    expect(words(days(page)[0])).toContain('iep.sessions.week.noSchool');
    expect(words(days(page)[0])).toContain('iep.sessions.number 9 24');
  });

  it('is there to read on an IEP that ended, without a button that changes anything', async () => {
    const page = await open(
      { ...week, canSetDays: false },
      { ...completed, endDate: '2026-06-25' },
    );
    expect(words(days(page)[1])).toContain('Speech therapy');
    expect(card(page).querySelectorAll('app-session-item button')).toHaveLength(0);
  });

  it('is read again after an edit of the IEP, and stays at the week that was shown', async () => {
    const page = await open();
    await page.click(page.button('iep.sessions.week.next', card(page)));
    await answerWeek(page, emptyWeek('2026-04-12'));
    await page.click(page.button('iep.sessions.add'));
    page.http
      .expectOne(`${IEP}/session-services/v1/sessions`)
      .flush({ ...withSessions, version: 8 });
    await page.render();
    const more = { ...counts, sessions: 25, withoutDay: 24 };
    const asked = await answerWeek(page, { ...emptyWeek('2026-04-12'), services: [more] });
    expect(asked).toBe('2026-04-12');
    expect(words(card(page))).toContain('iep.sessions.undated.count 24 25');
  });
});

describe('the sessions without a day', () => {
  it('are counted by service, closed at first, and read when they are opened, in pages', async () => {
    const page = await open();
    const toggle = page.button('iep.sessions.undated.count', card(page))!;
    expect(words(toggle)).toContain('iep.sessions.undated.count 23 24');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    page.http.expectNone((r) => r.url === UNDATED);
    await page.click(toggle);
    const first = page.http.expectOne((r) => r.url === UNDATED);
    expect(first.request.params.toString()).toBe('page=1&pageSize=20');
    first.flush(pageOf([session(2), session(3)], 3));
    await page.render();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(inList(page).map((i) => words(i.querySelector('span')))).toEqual([
      'iep.sessions.number 2 24',
      'iep.sessions.number 3 24',
    ]);
    await page.click(page.button('iep.sessions.more', card(page)));
    await page.click(page.button('iep.sessions.more', card(page)));
    const [again, second, ...more] = page.http.match((r) => r.url === UNDATED);
    expect(more).toEqual([]);
    expect(second.request.params.get('page')).toBe('2');
    again.flush(pageOf([session(2), session(3)], 3));
    second.flush(pageOf([session(4)], 3));
    await page.render();
    expect(inList(page)).toHaveLength(3);
    expect(page.button('iep.sessions.more', card(page))).toBeUndefined();
  });

  it('can be tried again when they could not be loaded', async () => {
    const page = await open();
    await page.click(page.button('iep.sessions.undated.count', card(page)));
    page.http
      .expectOne((r) => r.url === UNDATED)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry', card(page)));
    await answerList(page, [session(2)]);
    expect(inList(page)).toHaveLength(1);
  });

  it('are said to have a day each when none is left', async () => {
    const page = await open({ ...week, services: [{ ...counts, withDay: 24, withoutDay: 0 }] });
    expect(words(card(page))).toContain('iep.sessions.undated.none');
    expect(page.button('iep.sessions.undated.count', card(page))).toBeUndefined();
  });
});

describe('setting the day of a session', () => {
  it('has no button for who only reads, also not for their own session', async () => {
    const own = session(1, { plannedDate: '2026-04-06', isMine: true });
    const page = await open(
      {
        ...week,
        days: week.days.map((d) => (d.sessions.length ? { ...d, sessions: [own] } : d)),
        canSetDays: false,
      },
      readOnly(withSessions),
    );
    expect(words(days(page)[1])).toContain('iep.sessions.mine');
    expect(card(page).querySelectorAll('app-session-item button')).toHaveLength(0);
  });

  it('has no button on a session that is no longer Planned', async () => {
    const held = session(1, { plannedDate: '2026-04-06', status: 'Complete' });
    const page = await open({
      ...week,
      days: week.days.map((d) => (d.sessions.length ? { ...d, sessions: [held] } : d)),
    });
    expect(days(page)[1].querySelectorAll('button')).toHaveLength(0);
  });

  it('goes on quickly from one to the next: the list stays open, and the next one has the focus', async () => {
    const page = await openList([session(2), session(3), session(4)], 23);
    await page.click(page.button('iep.sessions.setDay', inList(page)[0]));
    expect(document.activeElement!.id).toBe('planned-date-x2');
    await typeIn(page, 'planned-date-x2', '2026-04-09');
    await page.click(page.button('common.save', inList(page)[0]));
    const put = page.http.expectOne(dayOf('x2'));
    expect(put.request.method).toBe('PUT');
    // The version is that of the session.
    expect(put.request.headers.get('If-Match')).toBe('"2"');
    expect(put.request.body).toEqual({ plannedDate: '2026-04-09' });
    const saved = session(2, { plannedDate: '2026-04-09', version: 50 });
    put.flush(saved);
    await page.render();
    // At once, before anything is read again.
    expect(words(days(page)[4])).toContain('iep.sessions.number 2 24');
    expect(words(card(page))).toContain('iep.sessions.undated.count 22 24');
    expect(document.activeElement!.id).toBe('set-day-x3');

    const now = { ...counts, withDay: 2, withoutDay: 22 };
    await answerWeek(page, {
      ...week,
      services: [now],
      days: week.days.map((d) => (d.date === '2026-04-09' ? { ...d, sessions: [saved] } : d)),
    });
    await answerList(page, [session(3), session(4)], 22);
    expect(inList(page)).toHaveLength(2);
    expect(document.activeElement!.id).toBe('set-day-x3');
    const { notifications } = TestBed.inject(NotificationService);
    expect(notifications().at(-1)!.messageKey).toBe('iep.sessions.daySet');
  });

  it('leads to the name of the service after the last one', async () => {
    const page = await openList([session(2)]);
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    page.http.expectOne(dayOf('x2')).flush(session(2, { plannedDate: '2026-04-09' }));
    await page.render();
    expect(document.activeElement!.id).toBe('undated-v1');
  });

  it('changes a day in the week, where the session keeps the focus', async () => {
    const page = await open();
    await page.click(page.button('iep.sessions.changeDay', days(page)[1]));
    expect(document.querySelector<HTMLInputElement>('#planned-date-x1')!.value).toBe('06/04/2026');
    const buttons = [...days(page)[1].querySelectorAll('.form-actions button')].map(words);
    expect(buttons).toEqual(['common.cancel', 'iep.sessions.clearDay', 'common.save']);
    await typeIn(page, 'planned-date-x1', '2026-04-09');
    await page.click(page.button('common.save', days(page)[1]));
    page.http.expectOne(dayOf('x1')).flush(session(1, { plannedDate: '2026-04-09', version: 9 }));
    await page.render();
    expect(words(days(page)[1])).toContain('iep.sessions.week.none');
    expect(words(days(page)[4])).toContain('Speech therapy');
    expect(document.activeElement!.id).toBe('set-day-x1');
  });

  it('takes a day away, and the session is without one again', async () => {
    const page = await open();
    await page.click(page.button('iep.sessions.changeDay', days(page)[1]));
    await page.click(page.button('iep.sessions.clearDay', days(page)[1]));
    const put = page.http.expectOne(dayOf('x1'));
    expect(put.request.body).toEqual({ plannedDate: null });
    put.flush(session(1));
    await page.render();
    expect(words(days(page)[1])).toContain('iep.sessions.week.none');
    expect(words(card(page))).toContain('iep.sessions.undated.count 24 24');
    expect(document.activeElement).toBe(card(page).querySelector('.week h3'));
  });

  it.each([
    ['no_school_day', {}, 'iep.errors.sessions.no_school_day'],
    [
      'day_off',
      { dayOffNameAr: 'يوم التأسيس', dayOffNameEn: 'Founding day' },
      'iep.errors.sessions.day_off \u2068Founding day',
    ],
    [
      'day_after_end',
      { lastDay: '2026-07-02' },
      'iep.errors.sessions.day_after_end \u206802/07/2026',
    ],
    ['day_past', {}, 'iep.errors.sessions.day_past'],
    ['teacher_absent', {}, 'iep.errors.sessions.teacher_absent'],
    ['teacher_full', {}, 'iep.errors.sessions.teacher_full'],
    ['student_full', {}, 'iep.errors.sessions.student_full'],
    ['room_full', { roomId: 'r1', roomName: 'Blue' }, 'iep.errors.sessions.room_full \u2068Blue'],
    ['room_not_offered', { roomId: 'r1' }, 'iep.errors.sessions.room_not_offered'],
  ])('says at the field why a day is refused: %s', async (code, more, says) => {
    const page = await openList([session(2)]);
    await setDay(page, inList(page)[0], 'x2', '2026-06-10');
    page.http
      .expectOne(dayOf('x2'))
      .flush({ code: `iep.sessions.${code}`, ...more }, { status: 400, statusText: 'Bad Request' });
    await page.render();
    expect(inList(page)[0].querySelector('app-form-field [role=alert]')!.textContent).toContain(
      says,
    );
    const input = document.querySelector<HTMLInputElement>('#planned-date-x2')!;
    expect(input.value).toBe('2026-06-10');
    // Another day can be tried.
    await typeIn(page, 'planned-date-x2', '2026-04-09');
    expect(inList(page)[0].querySelector('[role=alert]')).toBeNull();
    await page.click(page.button('common.save', inList(page)[0]));
    page.http.expectOne(dayOf('x2'));
  });

  it('does not send a day that has passed, nor an empty one', async () => {
    const page = await openList([session(2)]);
    await setDay(page, inList(page)[0], 'x2', '2026-04-06');
    expect(words(inList(page)[0])).toContain('iep.errors.sessions.day_past');
    await typeIn(page, 'planned-date-x2', '');
    await page.click(page.button('common.save', inList(page)[0]));
    expect(words(inList(page)[0])).toContain('validation.required');
    page.http.expectNone(dayOf('x2'));
  });

  it('reads an old version again, says so, and keeps what was typed', async () => {
    const page = await openList([session(2), session(3)]);
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    page.http.expectOne(dayOf('x2')).flush(...CONFLICT);
    await page.render();
    await answerWeek(page, week);
    await answerList(page, [session(2, { version: 70 }), session(3)]);
    expect(inList(page)[0].querySelector('[role=alert]')!.textContent).toContain(
      'iep.sessions.conflict',
    );
    expect(document.querySelector<HTMLInputElement>('#planned-date-x2')!.value).toBe('2026-04-09');
    await page.click(page.button('common.save', inList(page)[0]));
    expect(page.http.expectOne(dayOf('x2')).request.headers.get('If-Match')).toBe('"70"');
  });

  it('says on the card why when the session is no longer where it was', async () => {
    const page = await openList([session(2), session(3)]);
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    page.http.expectOne(dayOf('x2')).flush(...CONFLICT);
    await page.render();
    await answerWeek(page, week);
    await answerList(page, [session(3)]);
    expect(words(card(page).querySelector('.card > [role=alert]'))).toContain(
      'iep.sessions.conflict',
    );
    expect(document.activeElement!.id).toBe('sessions-title');
  });

  it('leaves the IEP and what is typed elsewhere on the page as they are, and has the history read again', async () => {
    const page = await openList([session(2)]);
    await page.click(page.button('iep.services.actions.total.open'));
    await typeIn(page, 'total-v1', '30');
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    page.http.expectOne(dayOf('x2')).flush(session(2, { plannedDate: '2026-04-09' }));
    await page.render();
    page.http.expectNone(IEP);
    page.http.expectOne((r) => r.url === HISTORY);
    expect(document.querySelector<HTMLInputElement>('#total-v1')!.value).toBe('30');
    await page.click(page.button('iep.services.actions.total.send'));
    const put = page.http.expectOne(`${IEP}/session-services/v1/total`);
    expect(put.request.headers.get('If-Match')).toBe('"7"');
  });

  it('says on the page that the IEP ended meanwhile, and the buttons go', async () => {
    const page = await openList([session(2)]);
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    page.http
      .expectOne(dayOf('x2'))
      .flush({ code: 'iep.ieps.not_open' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...completed, version: 12 });
    for (const asked of page.http.match((r) => r.url === WEEK)) {
      if (!asked.cancelled) asked.flush({ ...week, canSetDays: false });
    }
    await page.render();
    for (const asked of page.http.match((r) => r.url === WEEK)) {
      if (!asked.cancelled) asked.flush({ ...week, canSetDays: false });
    }
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.ieps.not_open');
    expect(card(page).querySelectorAll('app-session-item button')).toHaveLength(0);
  });

  it('asks before the page is left with a day that is not saved', async () => {
    const page = await openList([session(2)]);
    await page.click(page.button('iep.sessions.setDay', inList(page)[0]));
    await typeIn(page, 'planned-date-x2', '2026-04-09');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    expect(page.router.url).toBe('/iep/ieps/i1');
  });
});

describe('a day that is being saved while the session goes out of sight', () => {
  const lastMessage = () => TestBed.inject(NotificationService).notifications().at(-1);
  const refusal = [
    { code: 'iep.sessions.day_off', dayOffNameAr: 'يوم التأسيس', dayOffNameEn: 'Founding day' },
    { status: 400, statusText: 'Bad Request' },
  ] as const;

  /** Session 2 of the list, which is closed before the answer comes. */
  async function closedList() {
    const page = await openList([session(2), session(3)], 23);
    await setDay(page, inList(page)[0], 'x2', '2026-04-09');
    await page.click(page.button('iep.sessions.undated.count', card(page)));
    // It was sent, so nothing is lost and nothing is asked.
    expect(page.asked).toHaveLength(0);
    expect(inList(page)).toHaveLength(0);
    return page;
  }
  /** Session 1 of the week, which is turned before the answer comes. */
  async function turnedWeek() {
    const page = await open();
    await setDay(page, days(page)[1], 'x1', '2026-04-09');
    await page.click(page.button('iep.sessions.week.next', card(page)));
    expect(page.asked).toHaveLength(0);
    await answerWeek(page, emptyWeek('2026-04-12'));
    return page;
  }

  it('is saved, said and in the week and the history when the list was closed', async () => {
    const page = await closedList();
    page.http.expectOne(dayOf('x2')).flush(session(2, { plannedDate: '2026-04-09' }));
    await page.render();
    expect(words(days(page)[4])).toContain('iep.sessions.number 2 24');
    expect(words(card(page))).toContain('iep.sessions.undated.count 22 24');
    expect(lastMessage()).toMatchObject({ messageKey: 'iep.sessions.daySet' });
    page.http.expectOne((r) => r.url === HISTORY);
    expect(await answerWeek(page, week)).toBe('2026-04-05');
  });

  it('is saved, said and in the counts and the history when the week was turned', async () => {
    const page = await turnedWeek();
    page.http.expectOne(dayOf('x1')).flush(session(1, { plannedDate: '2026-04-09' }));
    await page.render();
    expect(lastMessage()).toMatchObject({ messageKey: 'iep.sessions.daySet' });
    page.http.expectOne((r) => r.url === HISTORY);
    // The week that was turned to stays.
    expect(await answerWeek(page, emptyWeek('2026-04-12'))).toBe('2026-04-12');
    expect(title(page)).toContain('12/04/2026');
  });

  it.each([
    ['the list was closed', closedList, 'x2', 'iep.sessions.number 2 24'],
    ['the week was turned', turnedWeek, 'x1', 'iep.sessions.number 1 24'],
  ])(
    'is refused on the card, with the name of the session, when %s',
    async (_, leave, id, name) => {
      const page = await leave();
      page.http.expectOne(dayOf(id)).flush(...refusal);
      await page.render();
      const alert = words(card(page).querySelector('.card > [role=alert]'));
      expect(alert).toContain('iep.errors.sessions.day_off \u2068Founding day');
      expect(alert).toContain('Speech therapy');
      expect(alert).toContain(name);
    },
  );

  it('is refused beside the session when the list was opened again', async () => {
    const page = await closedList();
    await page.click(page.button('iep.sessions.undated.count', card(page)));
    const lists = page.http.match((r) => r.url === UNDATED);
    lists.at(-1)!.flush(pageOf([session(2), session(3)], 23));
    await page.render();
    page.http.expectOne(dayOf('x2')).flush(...refusal);
    await page.render();
    expect(words(inList(page)[0].querySelector('[role=alert]'))).toContain(
      'iep.errors.sessions.day_off',
    );
  });
});

describe('a day that was typed and not saved', () => {
  const typed = async (p: Opened, item: HTMLElement, id: string) => {
    await p.click(p.button('iep.sessions.', item));
    await typeIn(p, `planned-date-${id}`, '2026-04-09');
  };

  it.each(['next', 'previous'])('is asked about before the %s week', async (way) => {
    const page = await open();
    await typed(page, days(page)[1], 'x1');
    page.confirms.answer = false;
    await page.click(page.button(`iep.sessions.week.${way}`, card(page)));
    expect(page.asked).toHaveLength(1);
    page.http.expectNone((r) => r.url === WEEK);
    expect(document.querySelector<HTMLInputElement>('#planned-date-x1')!.value).toBe('2026-04-09');
    page.confirms.answer = true;
    await page.click(page.button(`iep.sessions.week.${way}`, card(page)));
    page.http.expectOne((r) => r.url === WEEK);
  });

  it('is asked about before "This week"', async () => {
    const page = await open();
    await page.click(page.button('iep.sessions.week.next', card(page)));
    const later = emptyWeek('2026-04-12');
    later.days[1].sessions = [session(1, { plannedDate: '2026-04-13' })];
    await answerWeek(page, later);
    await typed(page, days(page)[1], 'x1');
    page.confirms.answer = false;
    await page.click(page.button('iep.sessions.week.now', card(page)));
    expect(page.asked).toHaveLength(1);
    page.http.expectNone((r) => r.url === WEEK);
  });

  it('is asked about before its list is closed', async () => {
    const page = await openList([session(2), session(3)]);
    await typed(page, inList(page)[0], 'x2');
    page.confirms.answer = false;
    await page.click(page.button('iep.sessions.undated.count', card(page)));
    expect(page.asked).toHaveLength(1);
    expect(document.querySelector<HTMLInputElement>('#planned-date-x2')!.value).toBe('2026-04-09');
    page.confirms.answer = true;
    await page.click(page.button('iep.sessions.undated.count', card(page)));
    expect(inList(page)).toHaveLength(0);
  });

  it('stays in the list without a question when only the week is turned, and nothing is asked without one', async () => {
    const page = await openList([session(2), session(3)]);
    await typed(page, inList(page)[0], 'x2');
    await page.click(page.button('iep.sessions.week.next', card(page)));
    await answerWeek(page, emptyWeek('2026-04-12'));
    expect(page.asked).toHaveLength(0);
    expect(document.querySelector<HTMLInputElement>('#planned-date-x2')!.value).toBe('2026-04-09');
  });
});

describe('"This week" after a change of the IEP', () => {
  it('is the week that is shown after a reopening', async () => {
    vi.setSystemTime(new Date('2026-07-21T08:00:00Z'));
    const page = await open(
      { ...emptyWeek('2026-06-28'), services: [{ ...counts, withDay: 0 }], canSetDays: false },
      { ...completed, endDate: '2026-06-25', canReopen: true },
    );
    expect(page.button('iep.sessions.week.now', card(page))).toBeUndefined();
    await page.click(page.button('iep.reopen.open'));
    await typeIn(page, 'reopen-reason', 'Too early');
    await typeIn(page, 'reopen-end-date', '2026-12-31');
    await page.click(page.button('iep.reopen.send', dialog()!));
    page.http
      .expectOne(`${IEP}/reopen`)
      .flush({ ...withSessions, endDate: '2026-12-31', version: 9 });
    await page.render();
    expect(await answerWeek(page, emptyWeek('2026-07-19'))).toBeNull();
    expect(title(page)).toContain('19/07/2026');
    expect(isOff(page.button('iep.sessions.week.now', card(page)))).toBe(true);
    await dialogGone(page);
  });

  it('is read again after another end date, and the week that was shown stays', async () => {
    vi.setSystemTime(new Date('2026-07-07T08:00:00Z'));
    const near = { ...withSessions, endDate: '2026-06-25' };
    const none = [{ ...counts, withDay: 0, withoutDay: 24 }];
    const page = await open({ ...emptyWeek('2026-06-28'), services: none }, near);
    await page.click(page.button('iep.sessions.week.previous', card(page)));
    await answerWeek(page, { ...emptyWeek('2026-06-21'), services: none });
    expect(page.button('iep.sessions.week.now', card(page))).toBeUndefined();
    await page.click(page.button('iep.ending.menu'));
    await page.click(
      [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')].find((i) =>
        i.textContent!.includes('iep.ending.extend.open'),
      ),
    );
    await typeIn(page, 'new-end-date', '2026-12-31');
    await page.click(page.button('iep.ending.extend.send', dialog()!));
    page.http.expectOne(`${IEP}/end-date`).flush({ ...near, endDate: '2026-12-31', version: 9 });
    await page.render();
    const asked = page.http.match((r) => r.url === WEEK);
    expect(asked.map((r) => r.request.params.get('week'))).toEqual(['2026-06-21', null]);
    asked[0].flush({ ...emptyWeek('2026-06-21'), services: none });
    asked[1].flush({ ...emptyWeek('2026-07-05'), services: none });
    await page.render();
    expect(title(page)).toContain('21/06/2026');
    expect(isOff(page.button('iep.sessions.week.now', card(page)))).toBe(false);
    await dialogGone(page);
  });
});

describe('the history of the sessions', () => {
  const value = (v: string) => ({ value: v, ar: null, en: null });
  const of = { value: null, ar: 'علاج النطق (منى)', en: 'Speech therapy (Mona)' };

  it('names the session of a day, an extra one, how many there are and how many moved', async () => {
    const line = (
      id: string,
      kind: 'PlannedDateChanged' | 'ExtraSessionAdded' | 'ServiceProviderChanged',
      changes: object[],
    ) => ({
      id,
      kind,
      by: sara,
      at: '2026-04-07T08:00:00Z',
      changes: changes as never[],
    });
    const page = await openPlan(activated, [
      line('h1', 'PlannedDateChanged', [
        {
          field: 'plannedDate',
          before: null,
          after: value('2026-04-09'),
          of: { value: null, ar: 'علاج النطق (منى), 3', en: 'Speech therapy (Mona), 3' },
        },
      ]),
      line('h2', 'ExtraSessionAdded', [
        { field: 'extraSessions', before: null, after: value('1'), of },
        { field: 'sessions', before: value('24'), after: value('25'), of },
      ]),
      line('h3', 'ServiceProviderChanged', [
        { field: 'sessionsMoved', before: null, after: value('12'), of },
      ]),
    ]);
    const [day, extra, moved] = [...page.el.querySelectorAll('app-history-card ol > li')].map(
      words,
    );
    expect(day).toContain('iep.history.kinds.PlannedDateChanged');
    expect(day).toContain(
      'iep.history.fields.plannedDate · Speech therapy (Mona) · iep.sessions.numberAlone 3',
    );
    expect(extra).toContain('iep.history.fields.extraSessions · Speech therapy (Mona): 1');
    expect(extra).toContain('iep.history.fields.sessions · Speech therapy (Mona): iep.history');
    expect(moved).toContain('iep.history.fields.sessionsMoved · Speech therapy (Mona): 12');
  });

  it('names the session that was started, signed or recorded, with its status in words', async () => {
    const of = { value: null, ar: 'علاج النطق (منى), 3', en: 'Speech therapy (Mona), 3' };
    const status = (before: string, after: string) => ({
      ...{ field: 'status', of },
      before: { value: before, ar: null, en: null },
      after: { value: after, ar: null, en: null },
    });
    const line = (kind: string, change: object) => ({
      ...{ id: kind, kind, by: sara, at: '2026-04-07T08:00:00Z' },
      changes: [change],
    });
    const page = await openPlan(activated, [
      line('SessionStarted', status('Planned', 'Draft')),
      line('SessionSigned', status('Draft', 'Incomplete')),
      line('SessionRecorded', { field: 'session', before: null, after: of, of: null }),
    ] as never[]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
    const name = 'Speech therapy (Mona) · iep.sessions.numberAlone 3';
    expect(lines[0]).toContain('iep.history.kinds.SessionStarted');
    expect(lines[0]).toContain(`iep.history.fields.status · ${name}`);
    expect(lines[2]).toContain(`iep.history.fields.session: ${name}`);
    const recorded = [...page.el.querySelectorAll('app-history-card ol > li')][2];
    const names = [...recorded.querySelectorAll('div:last-child app-sentence:last-child bdi')];
    expect(names.map((n) => n.textContent)).toEqual(['Speech therapy', 'Mona']);
  });

  it('keeps a name with a dot in it whole', async () => {
    const of = { value: null, ar: 'نطق · لغة (منى), 3', en: 'Speech · Language (Mona), 3' };
    const plannedDate = { field: 'plannedDate', before: null, after: { value: '2026-04-09' }, of };
    const page = await openPlan(activated, [
      {
        ...{ id: 'h1', kind: 'PlannedDateChanged', by: sara, at: '2026-04-07T08:00:00Z' },
        changes: [plannedDate],
      },
    ] as never[]);
    const label = page.el.querySelector('app-history-card ol > li div:last-child app-sentence')!;
    expect([...label.querySelectorAll('bdi')].map((n) => n.textContent)).toEqual([
      'Speech · Language',
      'Mona',
    ]);
  });

  it('says what happened around a session, with the reasons in words', async () => {
    const of = { value: null, ar: 'علاج النطق (منى), 3', en: 'Speech therapy (Mona), 3' };
    const plain = (text: string | null) => text && { value: text, ar: null, en: null };
    const change = (field: string, before: string | null, after: string | null) => ({
      ...{ field, of, before: plain(before), after: plain(after) },
    });
    const line = (kind: string, ...changes: object[]) => ({
      ...{ id: kind, kind, by: sara, at: '2026-04-07T08:00:00Z', changes },
    });
    const named = { field: 'session', before: null, after: of, of: null };
    const kinds = ['Proposed', 'Accepted', 'Applied'].map((k) => `SessionChange${k}`);
    const page = await openPlan(activated, [
      line(
        'SessionNotHeld',
        change('status', 'Planned', 'NotHeld'),
        change('notHeldReason', null, 'Other'),
        change('reason', null, 'A trip'),
      ),
      line('SessionSetBack', change('status', 'NotHeld', 'Planned')),
      line('SubstituteChanged', {
        ...change('substitute', null, null),
        after: { value: null, ar: 'منى', en: 'Mona' },
      }),
      line('SessionGuardianViewChanged', change('sessionShown', 'true', 'false')),
      ...kinds.map((kind) => line(kind, named)),
      line('SessionChangeRejected', change('reasonCode', null, 'IepEnded')),
      line('Completed', { ...change('sessionsNotHeld', null, '12'), of: null }),
    ] as never[]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map((li) =>
      [...li.querySelectorAll('div:not(.muted)')].map(words),
    );
    const name = 'Speech therapy (Mona) · iep.sessions.numberAlone 3';
    expect(lines[0].slice(1)).toEqual([
      `iep.history.fields.notHeldReason · ${name}: iep.sessions.notHeld.Other`,
      `iep.history.fields.reason · ${name}: A trip`,
    ]);
    expect(lines[1][0]).toContain(`iep.history.fields.status · ${name}`);
    expect(lines[2][0]).toContain(`iep.history.fields.substitute · ${name}`);
    expect(lines[3][0]).toContain(`iep.history.fields.sessionShown · ${name}`);
    for (const i of [4, 5, 6]) expect(lines[i]).toEqual([`iep.history.fields.session: ${name}`]);
    expect(lines[7]).toEqual([`iep.history.fields.reasonCode · ${name}: iep.rejectCodes.IepEnded`]);
    expect(lines[8]).toEqual(['iep.history.fields.sessionsNotHeld: 12']);
  });

  it('says of a file of a session which kind it is, who may see it and why it went', async () => {
    const of = { value: null, ar: 'علاج النطق (منى), 3', en: 'Speech therapy (Mona), 3' };
    const plain = (text: string | null) => text && { value: text, ar: null, en: null };
    const change = (field: string, before: string | null, after: string | null) => ({
      ...{ field, of, before: plain(before), after: plain(after) },
    });
    const line = (kind: string, ...changes: object[]) => ({
      ...{ id: kind, kind, by: sara, at: '2026-04-07T08:00:00Z', changes },
    });
    const page = await openPlan(activated, [
      line('SessionFileRequired', change('fileKind', null, 'Video')),
      line('SessionFileRemovalProposed', change('fileKind', 'Photo', 'Photo')),
      line('SessionFileRemoved', change('fileKind', 'Photo', null), change('reason', null, 'Old')),
      line('SessionFileGuardianViewChanged', change('fileShown', 'false', 'true')),
    ] as never[]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map((li) =>
      [...li.querySelectorAll('div:not(.muted)')].map(words),
    );
    const name = 'Speech therapy (Mona) · iep.sessions.numberAlone 3';
    const kind = (key: string) =>
      `iep.history.fields.fileKind · ${name}: iep.record.files.kinds.${key}`;
    expect(lines.slice(0, 3)).toEqual([
      [kind('Video')],
      [kind('Photo')],
      [kind('Photo'), `iep.history.fields.reason · ${name}: Old`],
    ]);
    expect(lines[3][0]).toContain(`iep.history.fields.fileShown · ${name}`);
  });
});
