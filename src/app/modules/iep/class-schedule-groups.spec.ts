import { expectFocusWaitsOn } from '@shared/testing';
import {
  ScheduleGroupChoice,
  ScheduleGroupSession,
  ScheduleItem,
  ScheduleStudent,
  ScheduleWeek,
} from './data-access/class-schedule-models';
import { PAGE, openClassSchedule, words } from './testing/open-class-schedule';
import {
  DAYS,
  MONDAY,
  THURSDAY,
  TUESDAY,
  approved,
  edit,
  huda,
  mona,
  noura,
  omar,
  salem,
  week,
  ziad,
} from './testing/schedule-data';
import { pageOf } from './testing/session-data';

const GRADE_1 = `${PAGE}?grade=g1`;
const RED = { id: 'r2', name: 'Red' };
const REFUSED = 'iep.classSchedule.group';

/** The week with these sessions of a group service, all of Mona on Tuesday. */
const grouped = (
  changes: Record<string, Partial<ScheduleItem>>,
  of: ScheduleWeek = week,
): ScheduleWeek => ({
  ...of,
  items: of.items.map((i) => ({ ...i, isGroupService: true, ...changes[i.sessionId] })),
});
const itemIn = (of: ScheduleWeek, id: string) => of.items.find((i) => i.sessionId === id)!;
const shown = (
  sessionId: string,
  student: ScheduleStudent,
  extra: Partial<ScheduleGroupSession> = {},
): ScheduleGroupSession => {
  const { service, number, minutes, version } = itemIn(week, sessionId);
  return {
    ...{ sessionId, student, service, number, minutes, version },
    ...{ room: null, groupId: null },
    ...extra,
  };
};
const choice = (extra: Partial<ScheduleGroupChoice> = {}): ScheduleGroupChoice => ({
  ...{ groupId: null, members: [], canJoin: [] },
  ...extra,
});
const TOGETHER = { 'x-salem': { groupId: 'g' }, 'x-noura': { groupId: 'g' } };

async function openPlaced(id: string, of: ScheduleWeek, group: ScheduleGroupChoice | null) {
  const p = await openClassSchedule({ url: GRADE_1, week: of });
  await p.click(p.session(id));
  p.asked('GET', '/days').flush([
    {
      ...{ sessionServiceId: 'v', sessionId: id, number: 1 },
      days: DAYS.map(({ date }) => ({
        date,
        refusal:
          date < TUESDAY
            ? { code: 'iep.sessions.day_past', dayOffNameAr: null, dayOffNameEn: null }
            : null,
        fullRoomIds: [],
      })),
    },
  ]);
  if (group) p.asked('GET', `/places/${id}/group`).flush(group);
  await p.render();
  const part = () => p.dialog()!.querySelector('app-placed-group');
  const press = (label: string) => p.click(p.buttonIn(part()!, `${REFUSED}.${label}`));
  return { ...p, part, press };
}

describe('groups in the Class Schedule', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('are offered only for a session of a group service', async () => {
    const { part, none } = await openPlaced('x-salem', week, null);
    expect(part()).toBeNull();
    none('GET', '/places/x-salem/group');
  });

  it('say quietly that nobody can join', async () => {
    const { part } = await openPlaced('x-salem', grouped({}), choice());
    expect(words(part())).toBe(`${REFUSED}.title ${REFUSED}.nobody`);
  });

  it('take a session with one tap, which gets the Room of this one and shows it in the register', async () => {
    const of = grouped({});
    const canJoin = [shown('x-noura', noura, { room: RED })];
    const p = await openPlaced('x-salem', of, choice({ canJoin }));
    expect(words(p.part())).toContain(`${REFUSED}.takesRoom`);
    p.buttonIn(p.part()!, `${REFUSED}.add Noura`)!.focus();
    await p.press('add Noura Speech therapy');
    expectFocusWaitsOn(`${REFUSED}.add Noura`);
    await p.press('add Noura Speech therapy');
    const sent = p.asked('PUT', '/places/x-noura/group');
    expect(sent.request.body).toEqual({ withSessionId: 'x-salem' });
    expect(sent.request.headers.get('If-Match')).toBe('"10"');
    const after = grouped({
      'x-salem': { groupId: 'g', version: 11 },
      'x-noura': { groupId: 'g', version: 11, room: itemIn(of, 'x-salem').room },
    });
    sent.flush(
      edit({
        item: itemIn(after, 'x-noura'),
        around: [itemIn(after, 'x-salem')],
        student: noura,
      }),
    );
    await p.render();
    // The dialog stays, and reads who is in the group now.
    await p.answer(
      'GET',
      '/places/x-salem/group',
      choice({ groupId: 'g', members: [shown('x-noura', noura, { groupId: 'g' })] }),
    );
    expect([...p.part()!.querySelectorAll('li')].map(words)).toEqual([
      'Salem Speech therapy',
      'Noura Speech therapy',
    ]);
    expect(words(document.activeElement)).toBe(`${REFUSED}.title`);
    const label = p.session('x-noura')!.getAttribute('aria-label');
    expect(label).toContain('iep.group.with Salem');
    expect(words(p.session('x-noura'))).toBe('Speech therapy');
    p.none('GET');
  });

  it('say that a session that can join is in another group, which it would leave', async () => {
    const canJoin = [shown('x-omar', omar, { groupId: 'other' }), shown('x-ziad', ziad)];
    const { part } = await openPlaced('x-salem', grouped({}), choice({ canJoin }));
    const [first, second] = [...part()!.querySelectorAll('li')].map(words);
    expect(first).toBe(`Omar Speech therapy ${REFUSED}.inAnother`);
    expect(second).toBe('Ziad Speech therapy');
  });

  it('let each of them go, and this session too', async () => {
    const members = [shown('x-noura', noura, { groupId: 'g' })];
    const p = await openPlaced('x-salem', grouped(TOGETHER), choice({ groupId: 'g', members }));
    expect(p.buttonIn(p.part()!, `${REFUSED}.remove Salem`)).toBeDefined();
    await p.press('remove Noura');
    const sent = p.asked('DELETE', '/places/x-noura/group');
    expect(sent.request.headers.get('If-Match')).toBe('"10"');
    const after = grouped({});
    sent.flush(
      edit({ item: itemIn(after, 'x-noura'), around: [itemIn(after, 'x-salem')], student: noura }),
    );
    await p.render();
    await p.answer('GET', '/places/x-salem/group', choice({ canJoin: [shown('x-noura', noura)] }));
    expect(p.buttonIn(p.part()!, `${REFUSED}.add Noura`)).toBeDefined();
    expect(p.session('x-salem')!.getAttribute('aria-label')).not.toContain('iep.group');
  });

  it.each([
    ['iep.session_groups.approve_first', 409, 'iep.errors.session_groups.approve_first'],
    ['iep.sessions.not_planned', 409, `${REFUSED}.notPlanned`],
    ['common.concurrency_conflict', 409, 'iep.classSchedule.changedMeanwhile'],
  ])('say why %s was refused, and read again who can join', async (code, status, says) => {
    const canJoin = [shown('x-noura', noura)];
    const p = await openPlaced('x-salem', grouped({}), choice({ canJoin }));
    await p.press('add Noura');
    await p.answer('PUT', '/places/x-noura/group', { code }, status);
    expect(words(p.part()!.querySelector('[role=alert]'))).toBe(says);
    p.asked('GET', '/places/x-salem/group');
    p.asked('GET');
  });

  it('say that another Room is for the whole group, and that another day leaves it', async () => {
    const members = [shown('x-noura', noura, { groupId: 'g' })];
    const p = await openPlaced('x-salem', grouped(TOGETHER), choice({ groupId: 'g', members }));
    const text = () => words(p.dialog());
    expect(text()).not.toContain(`${REFUSED}.roomOfAll`);
    await p.choose('place-room', 'Red');
    expect(text()).toContain(`${REFUSED}.roomOfAll`);
    const thursday = [...p.dialog()!.querySelectorAll('.days button')].find((b) =>
      words(b).startsWith('Thursday'),
    );
    await p.click(thursday);
    expect(text()).toContain(`${REFUSED}.leaves`);
    expect(text()).not.toContain(`${REFUSED}.roomOfAll`);
  });

  it('are only read on a day that has passed', async () => {
    const of = grouped({
      'x-salem': { day: MONDAY, groupId: 'g' },
      'x-noura': { day: MONDAY, groupId: 'g' },
    });
    const members = [shown('x-noura', noura, { groupId: 'g' })];
    const { part } = await openPlaced('x-salem', of, choice({ groupId: 'g', members }));
    expect(words(part())).toContain('Noura');
    expect(part()!.querySelectorAll('button')).toHaveLength(0);
  });

  it('have a mark in the list of a teacher, with whom', async () => {
    const p = await openClassSchedule({ url: `${PAGE}?by=teacher`, week: grouped(TOGETHER) });
    await p.click(p.el.querySelector(`#day-${mona.id}-${TUESDAY}`));
    const line = (id: string) => words(p.dialog()!.querySelector(`[data-session=${id}]`));
    expect(line('x-salem')).toContain('iep.group.with Noura');
    expect(line('x-omar')).not.toContain('iep.group');
  });

  it('are in the log of an approved week', async () => {
    const p = await openClassSchedule({ week: approved });
    await p.click(p.button('iep.classSchedule.changes.open'));
    const plan = (room: string | null) => ({ day: THURSDAY, room, priority: 'Normal' });
    const change = (id: string, kind: string, before: object, after: object) => ({
      ...{ id, kind, before, after, by: huda, teacher: mona, at: '2026-04-07T06:30:00Z' },
      ...{ orderedDay: null, sessionId: 'x-salem', student: salem, number: 1 },
      service: { ar: 'علاج النطق', en: 'Speech therapy' },
    });
    await p.answer(
      'GET',
      '/changes',
      pageOf([
        change('c1', 'Grouped', plan('Red'), plan('Blue')),
        change('c2', 'Ungrouped', plan('Blue'), plan('Blue')),
      ]),
    );
    const lines = [...p.dialog()!.querySelectorAll('li')].map((li) =>
      [...li.querySelectorAll('p')].slice(1, 3).map(words),
    );
    expect(lines).toEqual([
      [
        'iep.classSchedule.changes.grouped Thursday 9 April',
        'iep.classSchedule.changes.room Red Blue',
      ],
      ['iep.classSchedule.changes.ungrouped Thursday 9 April', 'iep.classSchedule.changes.teacher'],
    ]);
  });
});
