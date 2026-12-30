import { Location } from '@angular/common';
import { TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IepSessionRecord } from './data-access/session-models';
import { API, openIep } from './testing/open-iep';
import { NO_ANSWER, refusedWith, useSessionClock, words } from './testing/open-session';
import { arrivedAt, dialog, dialogGone } from './testing/page-actions';
import { planned, recording, withRecord } from './testing/session-data';

const GROUP = `${API}/sessions/groups/g1`;
const ASKS = 'Asks with two words';
const SAVED = 'iep.record.saveStates.saved';
const NOT_SAVED = 'iep.record.saveStates.notSaved';

/** The boards of both have the same objectives, so whatever goes astray would find a place. */
const sessionOf = (id: string, name: string, extra: Partial<IepSessionRecord> = {}) => ({
  ...recording,
  id,
  student: { ...recording.student, id: `s-${name}`, fullNameEn: name },
  ...extra,
});
const omar = sessionOf('x1', 'Omar');
const reem = sessionOf('x2', 'Reem');
const memberOf = (session: IepSessionRecord) => ({
  ...{ student: session.student, session, isLeftOpenTooLong: false },
  runningSince: session.runningSince,
});

const openGroup = (...sessions: IepSessionRecord[]) => openAt('/iep/groups/g1', ...sessions);
async function openAt(url: string, ...sessions: IepSessionRecord[]) {
  const page = await openIep(url);
  page.http
    .expectOne(GROUP)
    .flush({ id: 'g1', room: { id: 'r1', name: 'Blue' }, sessions: sessions.map(memberOf) });
  await page.render();
  for (const one of sessions) page.http.expectOne(`${API}/sessions/${one.id}`).flush(one);
  await page.render();
  const { el, http, render } = page;
  const tabs = () => [...el.querySelectorAll<HTMLElement>('[role=tab]')];
  const tab = (name: string) => tabs().find((t) => words(t)!.startsWith(name))!;
  /** The board that can be seen. */
  const board = () => {
    const shown = [...el.querySelectorAll<HTMLElement>('[role=tabpanel]')].filter((p) => !p.hidden);
    expect(shown).toHaveLength(1);
    return shown[0];
  };
  const card = () =>
    [...board().querySelectorAll('app-objective-card')].find((c) => c.textContent!.includes(ASKS))!;
  return {
    ...page,
    tabs,
    tab,
    board,
    card,
    marks: () => tabs().map((t) => words(t.querySelector('small'))),
    rate: (score: string) =>
      page.click([...card().querySelectorAll('button')].find((b) => words(b) === score)),
    pass: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await render();
    },
    saveOf: (id: string) => http.expectOne(`${API}/sessions/${id}/record`),
    take: async (sent: TestRequest, before: IepSessionRecord) => {
      sent.flush(withRecord(before, sent.request.body.record));
      await render();
    },
  };
}
const scoreIn = ({ request }: TestRequest) => request.body.record.results[0].score;

useSessionClock();

describe('the board of a group', () => {
  it('has a tab for each student, and only the board of the one that is open in sight', async () => {
    const page = await openGroup(omar, reem);
    expect(words(page.el.querySelector('h1'))).toBe('iep.group.session');
    expect(page.tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false']);
    expect(page.marks()).toEqual([SAVED, SAVED]);
    expect(page.board().getAttribute('aria-labelledby')).toBe(page.tab('Omar').id);
    // Beside the button to the end, whatever part of the board is on the screen.
    const bar = () => words(page.board().querySelector('app-record-bar'));
    expect(bar()).toContain('Omar');
    await page.click(page.tab('Reem'));
    expect(bar()).toContain('Reem');
    expect(bar()).not.toContain('Omar');
  });

  describe('the name on a tab', () => {
    /** What can be seen on each tab, without how it stands. */
    async function shownFor(...names: string[]) {
      const page = await openGroup(...names.map((name, i) => sessionOf(`x${i}`, name)));
      return {
        ...page,
        shown: page.tabs().map((t) => words(t.querySelector('bdi:not(.cdk-visually-hidden)'))),
      };
    }

    it('is the first and the family name, which a screen reader hears too, with the full one after it', async () => {
      const { shown, tabs } = await shownFor('Omar Khaled Ali Hassan', 'Omar Saad Ali Najjar');
      expect(shown).toEqual(['Omar Hassan', 'Omar Najjar']);
      const heard = tabs().map((t) => {
        const copy = t.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('[aria-hidden=true], small').forEach((e) => e.remove());
        // Each part is a line of its own.
        return [...copy.children].map(words).join(' ');
      });
      expect(heard).toEqual([
        'Omar Hassan (Omar Khaled Ali Hassan)',
        'Omar Najjar (Omar Saad Ali Najjar)',
      ]);
    });

    it('is the full one for those who share the first and the family name', async () => {
      const { shown } = await shownFor('Omar Khaled Hassan', 'Omar Saad Hassan', 'Reem Ali Najjar');
      expect(shown).toEqual(['Omar Khaled Hassan', 'Omar Saad Hassan', 'Reem Najjar']);
    });

    it.each([
      ['عبد الله محمد سالم آل سعد', 'عبد الله آل سعد'],
      ['نور الدين بن خالد أبو زيد', 'نور الدين أبو زيد'],
      ['Abdul Aziz Khaled Al Otaibi', 'Abdul Aziz Al Otaibi'],
      ['Omar', 'Omar'],
      ['Omar Hassan', 'Omar Hassan'],
    ])('keeps the parts of a name together: %s', async (full, short) => {
      expect((await shownFor(full, 'Reem Ali Najjar')).shown[0]).toBe(short);
    });
  });

  it('records each student separately, and saves the one that goes out of sight at once', async () => {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    expect(page.marks()).toEqual([NOT_SAVED, SAVED]);
    await page.click(page.tab('Reem'));
    const ofOmar = page.saveOf('x1');
    expect(scoreIn(ofOmar)).toBe(7);
    expect(words(page.card())).toContain('iep.record.notWorkedOn');
    await page.rate('3');
    await page.take(ofOmar, omar);
    expect(page.marks()).toEqual([SAVED, NOT_SAVED]);
    await page.pass(2_000);
    const ofReem = page.saveOf('x2');
    expect(scoreIn(ofReem)).toBe(3);
    await page.take(ofReem, reem);
    // Nothing is lost behind the tabs.
    await page.click(page.tab('Omar'));
    expect(words(page.card())).toContain('7 / 10');
    page.http.expectNone(`${API}/sessions/x1/record`);
  });

  it('keeps the open tab in the address, so that a reload comes to the same student', async () => {
    const page = await openGroup(omar, reem);
    expect(page.router.url).toBe('/iep/groups/g1?session=x1');
    const push = vi.spyOn(TestBed.inject(Location), 'go');
    await page.click(page.tab('Reem'));
    expect(page.router.url).toBe('/iep/groups/g1?session=x2');
    // No new entry in the history: Back leaves the board.
    expect(push).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const again = await openAt('/iep/groups/g1?session=x2', omar, reem);
    expect(words(again.board().querySelector('app-record-bar'))).toContain('Reem');
    TestBed.resetTestingModule();
    const other = await openAt('/iep/groups/g1?session=gone', omar, reem);
    expect(other.router.url).toBe('/iep/groups/g1?session=x1');
  });

  it('goes from tab to tab by the arrow keys, around the end too', async () => {
    const page = await openGroup(omar, reem);
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await page.render();
      return words(document.activeElement);
    };
    document.body.append(page.el);
    page.tab('Omar').focus();
    expect(await press('ArrowRight')).toMatch(/^Reem/);
    expect(page.tab('Reem').getAttribute('aria-selected')).toBe('true');
    expect(await press('ArrowRight')).toMatch(/^Omar/);
    expect(await press('End')).toMatch(/^Reem/);
    expect(page.tabs().map((t) => t.tabIndex)).toEqual([-1, 0]);
    page.el.remove();
  });

  it('finishes one student and goes on with the other', async () => {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    await page.click(page.button('iep.record.finish.title', page.board()));
    expect(words(dialog())).toContain('Omar');
    await page.click(page.button('iep.record.finish.sign', dialog()!));
    page.http.match(`${API}/sessions/x1/record`);
    const sign = page.http.expectOne(`${API}/sessions/x1/sign`);
    sign.flush(
      withRecord(omar, sign.request.body.record, {
        ...{ status: 'Complete', canRecord: false, runningSince: null },
      }),
    );
    await page.render();
    await dialogGone(page as never);
    expect(page.marks()).toEqual(['iep.sessions.statuses.Complete', SAVED]);
    expect(words(page.board())).toContain('iep.record.titles.Complete');
    expect(page.link('iep.group.toSession', page.board())!.getAttribute('href')).toBe(
      '/iep/sessions/x1',
    );
    await page.click(page.tab('Reem'));
    expect(page.board().querySelector('app-session-board')).not.toBeNull();
  });

  it('goes back once the last one that ran is saved for later', async () => {
    const page = await openGroup(omar, reem);
    const later = async (id: string, session: IepSessionRecord) => {
      await page.click(page.button('iep.record.saveForLater', page.board()));
      const sent = page.saveOf(id);
      expect(sent.request.body.keepRunning).toBe(false);
      sent.flush({ ...session, runningSince: null, version: 11 });
      await page.render();
    };
    await later('x1', omar);
    expect(page.router.url).toBe('/iep/groups/g1?session=x1');
    await page.click(page.tab('Reem'));
    await later('x2', reem);
    await arrivedAt(page, '/iep/sessions');
  });

  it('leads to the page of a session that was not started with the others', async () => {
    const page = await openGroup({ ...planned, id: 'x1', student: omar.student }, reem);
    // It opens where there is something to record.
    expect(page.tab('Reem').getAttribute('aria-selected')).toBe('true');
    await page.click(page.tab('Omar'));
    expect(words(page.board())).toContain('iep.record.titles.Planned');
    expect(page.board().querySelector('app-record-bar')).toBeNull();
  });

  it('says that the group is gone, and leads back', async () => {
    const page = await openIep('/iep/groups/g1');
    page.http.expectOne(GROUP).flush(...refusedWith('iep.session_groups.not_found', 404));
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'iep.errors.session_groups.not_found',
    );
    expect(page.link('iep.record.toMySessions')).toBeDefined();
  });
});

describe('leaving the board of a group', () => {
  it('saves all, and asks nothing when that went well', async () => {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    const left = page.router.navigateByUrl('/iep/my-week');
    await page.render();
    await page.take(page.saveOf('x1'), omar);
    expect(await left).toBe(true);
    expect(page.asked).toHaveLength(0);
  });

  it('says for whom something could not be saved, and stays when the person wants to', async () => {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    await page.click(page.tab('Reem'));
    page.saveOf('x1').flush(...NO_ANSWER);
    await page.render();
    // It is said of the one that is out of sight too.
    expect(words(page.el.querySelector('app-group-page > [role=status]'))).toBe(
      'iep.group.said Omar iep.record.said.notSaved',
    );
    await page.rate('3');
    page.confirms.answer = false;
    const left = page.router.navigateByUrl('/iep/my-week');
    await page.render();
    page.saveOf('x1').flush(...NO_ANSWER);
    await page.take(page.saveOf('x2'), reem);
    expect(await left).toBe(false);
    expect(page.asked).toHaveLength(1);
    expect(page.asked[0]).toMatchObject({
      messageKey: 'iep.group.unsaved',
      params: { names: 'Omar' },
    });
    expect(page.marks()).toEqual([NOT_SAVED, SAVED]);
  });
});

describe('work of a student behind another tab that was not taken', () => {
  const NOT_ALL = 'iep.group.notAllSaved';
  const said = (page: { el: HTMLElement }) =>
    words(page.el.querySelector('app-group-page > [role=status]'));
  type Opened = Awaited<ReturnType<typeof openGroup>>;

  /** Omar gets a result, and the teacher turns to Reem. */
  async function openWithWork() {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    await page.click(page.tab('Reem'));
    return page;
  }
  /** The API does not take this result, and takes the rest. */
  async function refuseResult(page: Opened) {
    page
      .saveOf('x1')
      .flush(...refusedWith('iep.session_results.not_yours', 403, { objectiveId: 'o1' }));
    await page.render();
    await page.take(page.saveOf('x1'), omar);
  }
  /** A substitute holds the session of Omar now. */
  async function takeOver(page: Opened) {
    page.saveOf('x1').flush(...refusedWith('iep.sessions.not_yours', 403));
    await page.render();
    page.http
      .expectOne(`${API}/sessions/x1`)
      .flush({ ...omar, isMine: false, canRecord: false, isContentHidden: true, version: 12 });
    await page.render();
  }
  const saveReemForLater = async (page: Opened) => {
    await page.click(page.button('iep.record.saveForLater', page.board()));
    page.saveOf('x2').flush({ ...reem, runningSince: null, version: 11 });
    await page.render();
  };

  it.each([
    ['a result was refused', refuseResult],
    ['somebody else took the session over', takeOver],
  ])('is on its tab and spoken when %s, and holds the page until it was seen', async (_, lose) => {
    const page = await openWithWork();
    await lose(page);
    expect(page.marks()).toEqual([NOT_ALL, SAVED]);
    expect(said(page)).toBe(`iep.group.said Omar iep.group.notTaken ${ASKS}`);

    // Leaving leads to it first.
    expect(await page.router.navigateByUrl('/iep/my-week')).toBe(false);
    await page.render();
    expect(page.tab('Omar').getAttribute('aria-selected')).toBe('true');
    expect(words(page.board())).toContain(ASKS);
    expect(words(page.board())).toContain('7 / 10');
    expect(page.router.url).toBe('/iep/groups/g1?session=x1');
    // It was seen, so nothing holds the page any more.
    expect(await page.router.navigateByUrl('/iep/my-week')).toBe(true);
    expect(page.asked).toHaveLength(0);
  });

  it('is shown in place of going back when the last one is saved for later', async () => {
    const page = await openWithWork();
    await takeOver(page);
    await saveReemForLater(page);
    expect(page.router.url).toBe('/iep/groups/g1?session=x1');
    expect(words(page.board())).toContain('iep.record.moved.lost');
  });

  it('is found by the save of leaving too', async () => {
    const page = await openGroup(omar, reem);
    await page.rate('7');
    const left = page.router.navigateByUrl('/iep/my-week');
    await page.render();
    await refuseResult(page);
    expect(await left).toBe(false);
    await page.render();
    expect(words(page.board())).toContain('iep.errors.session_results.not_yours');
  });
});

it('stays on the board of a group while one of its boards did not load', async () => {
  const page = await openIep('/iep/groups/g1');
  const sessions = [omar, reem].map(memberOf);
  page.http.expectOne(GROUP).flush({ id: 'g1', room: null, sessions });
  await page.render();
  page.http.expectOne(`${API}/sessions/x1`).flush(omar);
  page.http.expectOne(`${API}/sessions/x2`).flush(...NO_ANSWER);
  await page.render();
  const tabs = [...page.el.querySelectorAll('[role=tab]')].map(words);
  expect(tabs[1]).toMatch(/^Reem ?iep\.group\.notLoaded$/);
  await page.click(page.button('iep.record.saveForLater'));
  page.http
    .expectOne(`${API}/sessions/x1/record`)
    .flush({ ...omar, runningSince: null, version: 11 });
  await page.render();
  await vi.advanceTimersByTimeAsync(500);
  await page.render();
  expect(page.router.url).toBe('/iep/groups/g1?session=x1');
});
