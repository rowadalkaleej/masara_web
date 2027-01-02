import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { expectFocusOn, expectFocusWaitsOn, whyNot } from '@shared/testing';
import { IepSessionRecord } from './data-access/session-models';
import { mona, sara } from './testing/iep-data';
import { API, CONFLICT, IEP } from './testing/open-iep';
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
import { complete, iepOfSession, planned, proposed, recording } from './testing/session-data';

const NOT_HELD = 'iep.record.notHeld.';
const SUBSTITUTE = 'iep.record.substitute.';
const GUARDIAN = 'iep.record.guardian.';

const markable: IepSessionRecord = { ...planned, canMarkNotHeld: true };
const notHeld: IepSessionRecord = {
  ...planned,
  status: 'NotHeld',
  canStart: false,
  canSetBack: true,
  board: [],
  notHeld: { reason: 'Other', text: 'A trip', by: sara, at: '2026-04-07T08:00:00Z' },
  version: 10,
};
const alerts = (p: OpenedSession) =>
  [...p.el.querySelectorAll('[role=alert]')].map(words).filter(Boolean);
const radio = (p: OpenedSession, reason: string) =>
  [...p.el.querySelectorAll('mat-radio-button')]
    .find((r) => words(r) === `iep.sessions.notHeld.${reason}`)!
    .querySelector('input')!;
/** The value beside a label of the page. */
const valueOf = (p: OpenedSession, label: string) =>
  words(
    [...p.el.querySelectorAll('dt')].find((dt) => words(dt) === label)?.nextElementSibling ?? null,
  );
const answerIep = async (p: OpenedSession, iep = iepOfSession) => {
  p.http.expectOne(IEP).flush(iep);
  await p.render();
};

useSessionClock();

describe('a Planned session that was not held', () => {
  it('is marked with a reason in two steps, and its title says so', async () => {
    const page = await openSession(markable);
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    // One tap sends nothing, and the start is out of the way of the next.
    page.http.expectNone(`${SESSION}/not-held`);
    expect(page.button('iep.record.start')).toBeUndefined();
    expect(document.activeElement).toBe(radio(page, 'StudentAbsent'));
    expect([...page.el.querySelectorAll('mat-radio-button')].map(words)).toEqual(
      ['StudentAbsent', 'StaffAbsent', 'SchoolClosed', 'Other'].map(
        (r) => `iep.sessions.notHeld.${r}`,
      ),
    );
    await page.click(page.button(`${NOT_HELD}send`));
    expect(alerts(page)).toEqual([`${NOT_HELD}chooseReason`]);
    await page.click(radio(page, 'SchoolClosed'));
    expect(page.el.querySelector('#not-held-text')).toBeNull();
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    await page.click(page.button(`${NOT_HELD}send`));
    const sent = page.http.expectOne(`${SESSION}/not-held`);
    expect(sent.request.method).toBe('POST');
    expect(sent.request.headers.get('If-Match')).toBe('"9"');
    expect(sent.request.body).toEqual({ reason: 'SchoolClosed', text: null });
    sent.flush({
      ...notHeld,
      notHeld: { ...notHeld.notHeld!, reason: 'SchoolClosed', text: null },
    });
    await page.render();
    expect(page.title()).toBe('iep.record.titles.NotHeld');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(valueOf(page, `${NOT_HELD}reason`)).toBe('iep.sessions.notHeld.SchoolClosed');
    expect(refresh).toHaveBeenCalledWith(true);
  });

  it('needs a text for another reason, which is asked about before the page is left', async () => {
    const page = await openSession(markable);
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    await page.click(radio(page, 'Other'));
    await page.click(page.button(`${NOT_HELD}send`));
    expect(alerts(page)).toEqual(['validation.required']);
    page.http.expectNone(`${SESSION}/not-held`);
    await page.type('#not-held-text', '  A trip ');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/sessions');
    expect(page.asked).toHaveLength(1);
    await page.click(page.button(`${NOT_HELD}send`));
    const sent = page.http.expectOne(`${SESSION}/not-held`);
    expect(sent.request.body).toEqual({ reason: 'Other', text: 'A trip' });
  });

  it('goes back to its button without a reason', async () => {
    const page = await openSession(markable);
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    await page.click(page.button('common.cancel'));
    expect(words(document.activeElement)).toBe(`${NOT_HELD}open`);
    expect(page.button('iep.record.start')).toBeDefined();
  });

  it('says on top why it was refused, and keeps what was chosen', async () => {
    const page = await openSession(markable);
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    await page.click(radio(page, 'StaffAbsent'));
    await page.click(page.button(`${NOT_HELD}send`));
    page.http.expectOne(`${SESSION}/not-held`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(SESSION).flush({ ...markable, plannedDate: '2026-04-01', version: 12 });
    await page.render();
    expect(alerts(page)).toEqual(['iep.sessions.conflict']);
    expect(document.activeElement).toBe(page.el.querySelector('[role=alert]'));
    expect(radio(page, 'StaffAbsent').checked).toBe(true);
    await page.click(page.button(`${NOT_HELD}send`));
    const again = page.http.expectOne(`${SESSION}/not-held`);
    expect(again.request.headers.get('If-Match')).toBe('"12"');
  });

  it('counts as marked when only the answer was lost, and names who was faster', async () => {
    for (const by of [sara, mona]) {
      const page = await openSession(markable);
      await page.click(page.exactly(`${NOT_HELD}open`, page.el));
      await page.click(radio(page, 'StaffAbsent'));
      await page.click(page.button(`${NOT_HELD}send`));
      page.http.expectOne(`${SESSION}/not-held`).flush(...NO_ANSWER);
      await page.render();
      expect(alerts(page)).toEqual(['iep.record.notReached']);
      await page.click(page.button(`${NOT_HELD}send`));
      page.http.expectOne(`${SESSION}/not-held`).flush(...refusedWith('iep.sessions.not_planned'));
      await page.render();
      page.http.expectOne(SESSION).flush({ ...notHeld, notHeld: { ...notHeld.notHeld!, by } });
      await page.render();
      expect(alerts(page)).toHaveLength(by === sara ? 0 : 1);
      expect(valueOf(page, `${NOT_HELD}by`)).toContain(by.fullNameEn);
      TestBed.resetTestingModule();
    }
  });

  it('closes its form for another session, and when it can no longer be marked', async () => {
    const page = await openSession(markable);
    const form = () => page.el.querySelector('app-not-held-form');
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    await page.router.navigateByUrl('/iep/sessions/x4');
    await page.render();
    page.http.expectOne(`${API}/sessions/x4`).flush({ ...markable, id: 'x4' });
    await page.render();
    expect(form()).toBeNull();
    await page.click(page.exactly(`${NOT_HELD}open`, page.el));
    await page.click(radio(page, 'StaffAbsent'));
    const refuse = async (now: IepSessionRecord) => {
      page.http.expectOne((r) => r.url.endsWith('/not-held')).flush(...CONFLICT);
      await page.render();
      page.http.expectOne(`${API}/sessions/x4`).flush({ ...now, id: 'x4' });
      await page.render();
    };
    await page.click(page.button(`${NOT_HELD}send`));
    await refuse({ ...notHeld, notHeld: { ...notHeld.notHeld!, by: mona } });
    await page.click(page.button(`${NOT_HELD}setBack`));
    page.http.expectOne(`${API}/sessions/x4/set-back`).flush({ ...markable, id: 'x4' });
    await page.render();
    expect(form()).toBeNull();
  });

  it('cannot be marked by who may not', async () => {
    const page = await openSession({ ...planned, canStart: false, isMine: false, board: [] });
    expect(page.button(`${NOT_HELD}open`)).toBeUndefined();
  });
});

describe('a session that is marked as Not held', () => {
  it('has the reason, what was written and who said it, and can be set back', async () => {
    const page = await openSession(notHeld);
    expect(valueOf(page, `${NOT_HELD}reason`)).toBe('iep.sessions.notHeld.Other A trip');
    expect([...page.el.querySelectorAll('bdi')].map(words)).toContain('A trip');
    expect(valueOf(page, `${NOT_HELD}by`)).toBe('iep.record.byAt Sara 07/04/2026 11:00');
    expect(page.el.querySelector('app-session-record-view')).toBeNull();
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    await page.click(page.button(`${NOT_HELD}setBack`));
    const sent = page.http.expectOne(`${SESSION}/set-back`);
    expect(sent.request.headers.get('If-Match')).toBe('"10"');
    sent.flush({ ...markable, version: 11 });
    await page.render();
    expect(page.title()).toBe('iep.record.titles.Planned');
    expect(document.activeElement).toBe(page.el.querySelector('h2'));
    expect(page.button('iep.record.start')).toBeDefined();
    expect(refresh).toHaveBeenCalledWith(true);
  });

  it('says that the IEP ended when that took it, and names nobody', async () => {
    const page = await openSession({
      ...notHeld,
      canSetBack: false,
      iep: { ...notHeld.iep, status: 'Completed' },
      notHeld: { reason: 'IepEnded', text: null, by: null, at: '2026-06-01T08:00:00Z' },
    });
    expect(valueOf(page, `${NOT_HELD}reason`)).toBe('iep.sessions.notHeld.IepEnded');
    expect(page.el.textContent).toContain(`${NOT_HELD}iepEnded`);
    expect(page.el.textContent).not.toContain(`${NOT_HELD}by`);
    expect(page.button(`${NOT_HELD}setBack`)).toBeUndefined();
  });
});

describe('a Planned session whose day has passed', () => {
  it('says so on top, with the two ways out', async () => {
    const page = await openSession({ ...markable, needsRecording: true });
    expect(words(page.el.querySelector('.needs'))).toBe(
      'iep.sessions.marks.needsRecording iep.record.needsRecording.yours',
    );
    expect([...page.el.querySelectorAll('.ways button')].map(words)).toEqual([
      'iep.record.start',
      `${NOT_HELD}open`,
    ]);
  });

  it('asks nobody who can do nothing about it', async () => {
    const page = await openSession({ ...planned, canStart: false, needsRecording: true });
    expect(words(page.el.querySelector('.needs'))).toContain('iep.record.needsRecording.others');
    expect(page.el.querySelectorAll('.ways button')).toHaveLength(0);
  });
});

describe('the substitute of a session', () => {
  const withMona: IepSessionRecord = { ...planned, substitute: mona, isMine: false };

  it('is named to every reader, and the provider who is replaced reads why there is no start', async () => {
    const theirs = { ...withMona, provider: mona, substitute: { ...sara, id: 'u7' } };
    const reader = await openSession({ ...theirs, canStart: false, board: [] });
    expect(valueOf(reader, `${SUBSTITUTE}title`)).toBe(`${SUBSTITUTE}holds Sara Mona`);
    TestBed.resetTestingModule();
    const provider = await openSession({ ...withMona, canStart: false, board: [] });
    expect(valueOf(provider, `${SUBSTITUTE}title`)).toBe(
      `${SUBSTITUTE}holds Mona Sara ${SUBSTITUTE}replaced`,
    );
    expect(provider.button('iep.record.start')).toBeUndefined();
  });

  it('reads on the board whose objectives these are, without another line above it', async () => {
    const page = await openSession({ ...recording, provider: mona, substitute: sara });
    const parts = [...page.el.querySelector('.line')!.parentElement!.children].map((e) =>
      e.tagName === 'APP-SESSION-BOARD' ? 'board' : e.className,
    );
    expect(parts.indexOf('board') - parts.indexOf('line')).toBe(1);
    expect(words(page.el.querySelector('.line'))).toContain(`${SUBSTITUTE}objectivesOf Mona`);
    expect(valueOf(page, `${SUBSTITUTE}title`)).toBe(`${SUBSTITUTE}youHold Mona`);
  });

  it('is set from the care team members with access without the provider, changed and taken off', async () => {
    const lina = { id: 'u5', fullName: 'لينا', fullNameEn: 'Lina' };
    const [member] = iepOfSession.careTeam;
    const team = [
      ...iepOfSession.careTeam,
      { ...member, user: lina },
      { ...member, user: { id: 'u6', fullName: 'هدى', fullNameEn: 'Huda' }, hasAccess: false },
    ];
    const page = await openSession({ ...planned, canSetSubstitute: true });
    page.http.expectNone(IEP);
    await page.click(page.button(`${SUBSTITUTE}set`));
    await answerIep(page, { ...iepOfSession, careTeam: team });
    await page.click(page.el.querySelector<HTMLElement>('#substitute'));
    const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
    expect(options.map(words)).toEqual(['Mona', 'Lina']);
    await page.click(options[0]);
    await page.click(page.button('common.save'));
    const sent = page.http.expectOne(`${SESSION}/substitute`);
    expect(sent.request.method).toBe('PUT');
    expect(sent.request.headers.get('If-Match')).toBe('"9"');
    expect(sent.request.body).toEqual({ userId: 'u2' });
    sent.flush({ ...withMona, canSetSubstitute: true, version: 10 });
    await page.render();
    expect(valueOf(page, `${SUBSTITUTE}title`)).toContain(`${SUBSTITUTE}holds Mona Sara`);
    expect(words(document.activeElement)).toBe(`${SUBSTITUTE}title`);
    expect(page.button(`${SUBSTITUTE}change`)).toBeDefined();
    await page.click(page.button(`${SUBSTITUTE}takeOff`));
    const off = page.http.expectOne(`${SESSION}/substitute`);
    expect(off.request.body).toEqual({ userId: null });
    off.flush({ ...planned, canSetSubstitute: true, version: 11 });
    await page.render();
    expect(valueOf(page, `${SUBSTITUTE}title`)).toBeUndefined();
  });

  it('is refused with the reason of the API, and the form stays', async () => {
    const page = await openSession({ ...planned, canSetSubstitute: true });
    await page.click(page.button(`${SUBSTITUTE}set`));
    // Who can be chosen is still loading.
    expect(whyNot(page.button('common.save')!)).toBe('common.loading');
    page.http.expectOne(IEP).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(whyNot(page.button('common.save')!)).toBe('common.loadFailed');
    await page.click(page.button('common.retry'));
    await answerIep(page);
    await page.click(page.button('common.save'));
    page.http.expectNone(`${SESSION}/substitute`);
    await page.click(page.el.querySelector<HTMLElement>('#substitute'));
    await page.click(document.querySelector<HTMLElement>('mat-option'));
    page.button('common.save')!.focus();
    await page.click(page.button('common.save'));
    expectFocusWaitsOn('common.save');
    page.http
      .expectOne(`${SESSION}/substitute`)
      .flush(...refusedWith('iep.sessions.substitute_not_on_care_team', 400));
    await page.render();
    page.http.expectOne(SESSION).flush({ ...planned, canSetSubstitute: true });
    await page.render();
    expect(alerts(page)).toEqual(['iep.errors.sessions.substitute_not_on_care_team']);
    expect(page.el.querySelector('#substitute')).not.toBeNull();
  });
});

describe('whether the guardian reads a session', () => {
  const setting: IepSessionRecord = { ...complete, canSetGuardianView: true };
  const card = (p: OpenedSession) => p.el.querySelector<HTMLElement>('app-session-guardian')!;
  const button = (p: OpenedSession) => card(p).querySelector('button')!;
  const shownTo = (parts: string[], rest = {}) => ({
    ...iepOfSession,
    guardianView: {
      ...iepOfSession.guardianView!,
      parts,
      ...rest,
    } as typeof iepOfSession.guardianView,
  });

  it('is for who decides it only', async () => {
    const page = await openSession({ ...complete, isReadByGuardian: true });
    expect(card(page)).toBeNull();
    expect(page.el.textContent).not.toContain(GUARDIAN);
  });

  it('is said, and hidden and shown again with one button that keeps the focus', async () => {
    const page = await openSession({ ...setting, isReadByGuardian: true });
    page.http.expectNone(IEP);
    expect(words(card(page))).toContain(`${GUARDIAN}read`);
    button(page).focus();
    await page.click(button(page));
    expectFocusWaitsOn(`${GUARDIAN}hide`);
    const sent = page.http.expectOne(`${SESSION}/guardian-view`);
    expect(sent.request.method).toBe('PUT');
    expect(sent.request.headers.get('If-Match')).toBe('"20"');
    expect(sent.request.body).toEqual({ isHidden: true });
    sent.flush({ ...setting, isHiddenFromGuardian: true, version: 21 });
    await page.render();
    expect(words(card(page))).toContain(`${GUARDIAN}hidden`);
    expect(words(button(page))).toBe(`${GUARDIAN}show`);
    expectFocusOn(`${GUARDIAN}show`);
    await page.click(button(page));
    const back = page.http.expectOne(`${SESSION}/guardian-view`);
    expect(back.request.body).toEqual({ isHidden: false });
  });

  it.each([
    ['off for the whole IEP', shownTo(['Services']), 'off'],
    ['off with the cancelled IEP', shownTo([], { isCancelledShown: false }), 'cancelled'],
  ])('says plainly that hiding has no effect while it is %s', async (_, iep, state) => {
    const page = await openSession(setting);
    await answerIep(page, iep);
    expect(words(card(page))).toContain(`${GUARDIAN}${state}`);
    expect(words(card(page))).toContain(`${GUARDIAN}noEffect`);
    expect(card(page).querySelector('a')!.getAttribute('href')).toBe('/iep/ieps/i1');
    expect(words(button(page))).toBe(`${GUARDIAN}hide`);
  });

  it('says of one that is not over when they will read it, and that they never see what the end took', async () => {
    const on = shownTo(['SessionDetailsAndNotes']);
    const page = await openSession({ ...planned, canSetGuardianView: true });
    await answerIep(page, on);
    expect(words(card(page))).toContain(`${GUARDIAN}later`);
    TestBed.resetTestingModule();
    const ended = await openSession({
      ...notHeld,
      canSetGuardianView: true,
      notHeld: { reason: 'IepEnded', text: null, by: null, at: '2026-06-01T08:00:00Z' },
    });
    expect(words(card(ended))).toContain(`${GUARDIAN}ended`);
    expect(button(ended)).toBeNull();
    TestBed.resetTestingModule();
    const unfinished = await openSession({
      ...{ ...recording, canRecord: false, isUnfinished: true, canSetGuardianView: true },
    });
    expect(words(card(unfinished))).toContain(`${GUARDIAN}unfinished`);
    expect(button(unfinished)).toBeNull();
  });

  it('saves nothing of a tap that is on its way, and loses none', async () => {
    const page = await openSession({
      ...recording,
      canSetGuardianView: true,
      isReadByGuardian: true,
    });
    await page.tap('Asks with two words', '7');
    await page.click(button(page));
    page.http
      .expectOne(`${SESSION}/guardian-view`)
      .flush({ ...recording, canSetGuardianView: true, isHiddenFromGuardian: true, version: 11 });
    await page.render();
    expect(page.result('Asks with two words')).toBe('7 / 10');
    await page.pass(2_000);
    const save = page.http.expectOne(RECORD);
    expect(save.request.headers.get('If-Match')).toBe('"11"');
    expect(page.sent(save)).toEqual({ o1: 7 });
  });
});

describe('a session that was signed', () => {
  it('long after it was held says that it was entered late', async () => {
    const page = await openSession({ ...complete, isEnteredLate: true });
    expect(page.el.textContent).toContain('iep.sessions.marks.enteredLate');
    TestBed.resetTestingModule();
    const other = await openSession(complete);
    expect(other.el.textContent).not.toContain('enteredLate');
  });

  it('changes with a reason only while the IEP is active, and was changed always', async () => {
    const changes = [{ ...proposed, status: 'Accepted' as const }];
    const iep = { ...complete.iep, status: 'Completed' as const };
    for (const [session, says, saysNot] of [
      [complete, ['completeHint', 'onlyWithReason'], 'wasChanged'],
      [{ ...complete, changes }, ['changes.wasChanged', 'onlyWithReason'], 'completeHint'],
      [{ ...complete, iep }, ['completeHint'], 'onlyWithReason'],
      [{ ...complete, iep, changes }, ['changes.wasChanged'], 'onlyWithReason'],
    ] as const) {
      const page = await openSession({ ...session, changes: [...session.changes] });
      for (const key of says) expect(page.el.textContent).toContain(`iep.record.${key}`);
      expect(page.el.textContent).not.toContain(saysNot);
      TestBed.resetTestingModule();
    }
  });

  it('or only started says on an ended IEP that it was never finished', async () => {
    const ended = { canRecord: false, isUnfinished: true, runningSince: null };
    const iep = { ...recording.iep, status: 'Completed' as const };
    const page = await openSession({ ...recording, ...ended, iep });
    expect(page.title()).toBe('iep.record.titles.Draft');
    expect(page.el.textContent).toContain('iep.record.unfinished');
    expect(page.el.querySelector('app-session-record-view')).not.toBeNull();
    TestBed.resetTestingModule();
    const hidden = await openSession({
      ...{ ...recording, ...ended, iep, isContentHidden: true, board: [], isMine: false },
    });
    expect(hidden.el.textContent).toContain('iep.record.unfinishedHidden');
    // Nobody is recording it any more.
    expect(words(hidden.el)).not.toMatch(/iep\.record\.hidden/);
  });
});
