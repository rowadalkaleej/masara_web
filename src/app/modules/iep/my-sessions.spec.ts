import { MyStudentSessions } from './data-access/session-models';
import { API, IEP, answerTeam, openIep, openPlan } from './testing/open-iep';
import { mine, pageOf, week, withSessions } from './testing/session-data';

const MINE = `${API}/sessions/mine`;
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
type Opened = Awaited<ReturnType<typeof openIep>>;

const answer = async (p: Opened, students: MyStudentSessions[], totalCount = students.length) => {
  const asked = p.http.expectOne((r) => r.url === MINE);
  asked.flush(pageOf(students, totalCount));
  await p.render();
  return asked.request.params.toString();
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
    expect(next).toMatch(/Thursday,? 9 April 2026/);
    expect(next).toContain('Speech therapy');
    expect(next).toContain('iep.sessions.number 3 24 · 45 minutes');
    // The one whose day has passed stands apart.
    expect(earlier).toMatch(/Wednesday,? 1 April 2026/);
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

it('the page of an IEP that is opened without that link keeps its place', async () => {
  const page = await openPlan(withSessions);
  expect(document.activeElement!.id).not.toBe('sessions-title');
  expect(page.el.querySelector('app-sessions-card')).not.toBeNull();
});
