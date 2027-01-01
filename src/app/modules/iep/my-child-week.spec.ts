import { GuardianWeek } from './data-access/guardian-models';
import { words } from './testing/open-class-schedule';
import { openForGuardian } from './testing/open-my-iep';

const URL = '/api/v1/iep/my-children/s1/week';

const childWeek: GuardianWeek = {
  startDate: '2026-04-05',
  endDate: '2026-04-09',
  today: '2026-04-07',
  days: [
    {
      date: '2026-04-07',
      sessions: [
        {
          service: { ar: 'المهارات الحركية', en: 'Motor skills' },
          teacher: { fullName: 'رامي', fullNameEn: 'Rami' },
          minutes: 30,
          room: null,
          movedFrom: null,
        },
        {
          service: { ar: 'علاج النطق', en: 'Speech therapy' },
          teacher: { fullName: 'منى', fullNameEn: 'Mona' },
          minutes: 45,
          room: 'Blue',
          movedFrom: '2026-04-05',
        },
      ],
    },
  ],
};

/** The pages above this one, as its header names them. */
const pagesAbove = (el: Element) =>
  [...el.querySelectorAll('app-page-header nav a')].map((a) => [
    a.textContent!.trim(),
    a.getAttribute('href'),
  ]);

describe("the guardian's week", () => {
  async function open(answer: GuardianWeek, query = '') {
    const p = await openForGuardian(`/my-children/s1/week${query}`);
    const asked = p.http.expectOne((r) => r.url === URL);
    asked.flush(answer);
    await p.render();
    return { ...p, asked: asked.request.params.toString() };
  }

  it('draws grey lines until the week is read', async () => {
    const p = await openForGuardian('/my-children/s1/week');
    expect(p.el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('stands under the page of the child, also when it could not be read', async () => {
    const above = [
      ['nav.myChildren', '/my-children'],
      ['layout.childPage', '/my-children/s1'],
    ];
    const p = await openForGuardian('/my-children/s1/week');
    expect(pagesAbove(p.el)).toEqual(above);
    p.http.expectOne((r) => r.url === URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await p.render();
    expect(pagesAbove(p.el)).toEqual(above);
  });

  it('has one line for each day, with the services and a note at what was moved', async () => {
    const p = await open(childWeek);
    const lines = [...p.el.querySelectorAll('summary')].map(words);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Tuesday 7 April');
    expect(lines[0]).toContain('Motor skills and Speech therapy');
    const names = [...p.el.querySelector('summary')!.querySelectorAll('.day + span bdi')];
    expect(names.map((name) => name.textContent)).toEqual(['Motor skills', 'Speech therapy']);
    expect(lines[0]).toContain('iep.myChildWeek.movedFrom');
    // The rest comes with a tap.
    expect(p.el.querySelector('details')!.open).toBe(false);
    expect(lines[0]).not.toContain('Mona');
  });

  it('shows the teacher, the duration and the Room on a tap, and no clock time', async () => {
    const p = await open(childWeek);
    p.el.querySelector('summary')!.click();
    await p.render();
    expect(p.el.querySelector('details')!.open).toBe(true);
    const sessions = [...p.el.querySelectorAll('.session')].map(words);
    expect(sessions[0]).toContain('Rami');
    expect(sessions[0]).not.toContain('iep.classSchedule.room');
    expect(sessions[1]).toContain('Mona');
    expect(sessions[1]).toContain('iep.classSchedule.room: Blue');
    expect(words(p.el)).not.toMatch(/\d\d:\d\d/);
  });

  it('says only that there is nothing to show, whatever the reason', async () => {
    const p = await open({ ...childWeek, days: [] });
    expect(words(p.el)).toContain('iep.myChildWeek.empty');
  });

  it('opens on the week of the message, and turns to the next one', async () => {
    const p = await open(childWeek, '?week=2026-04-07');
    expect(p.asked).toBe('week=2026-04-07');
    const next = [...p.el.querySelectorAll('button')].find((b) =>
      words(b).includes('iep.sessions.week.next'),
    )!;
    next.click();
    await p.render();
    const asked = p.http.expectOne((r) => r.url === URL);
    expect(asked.request.params.get('week')).toBe('2026-04-14');
  });

  it('says that the page was not found for the child of somebody else', async () => {
    const p = await openForGuardian('/my-children/s1/week');
    p.http
      .expectOne((r) => r.url === URL)
      .flush({ code: 'iep.students.not_found' }, { status: 404, statusText: 'Not found' });
    await p.render();
    expect(words(p.el.querySelector('[role="alert"]'))).toBe('iep.myIep.notFound');
  });
});
