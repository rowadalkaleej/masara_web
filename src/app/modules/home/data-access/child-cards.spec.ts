import { childCards } from './child-cards';
import { HomeData, MyChild } from './models';

const child = (studentId: string) => ({ studentId }) as MyChild;
const nothing = {
  children: [child('s1'), child('s2')],
  ...{ parentItemsToAnswer: [], activitiesToDo: [], unopenedReports: [] },
  ...{ unopenedConversations: [], nextSessions: [] },
} as unknown as HomeData;

describe('the cards of a guardian', () => {
  it('are one for each child, in the order of the API', () => {
    expect(childCards(nothing)).toEqual([
      { child: child('s1'), lines: [] },
      { child: child('s2'), lines: [] },
    ]);
  });

  const report = (reportId: string, isUpdated = false) => ({
    ...{ studentId: 's1', reportId, kind: 'OnDemand' as const, isUpdated },
    ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
  });
  const conversation = (conversationId: string, hasNewMessage = true) => ({
    ...{ conversationId, studentId: 's1', hasNewMessage },
  });
  const request = (conversationId: string, count: number) => ({
    ...{ conversationId, studentId: 's1', title: 'Week 1', count },
  });
  const questions = [{ studentId: 's1', itemCount: 3 }];
  /** The lines of the first child. The second never has any. */
  const linesWith = (data: Partial<HomeData>) => {
    const [first, second] = childCards({ ...nothing, ...data });
    expect(second.lines).toEqual([]);
    return first.lines.map((l) => [l.key, l.textKey, l.n, l.link.join('/'), l.fragment]);
  };

  it.each<[string, Partial<HomeData>, unknown[]]>([
    [
      'one conversation',
      { unopenedConversations: [conversation('c1')] },
      ['new', 'home.card.conversations', 1, '/conversations/c1', undefined],
    ],
    [
      'several conversations',
      { unopenedConversations: [conversation('c1'), conversation('c2')] },
      ['new', 'home.card.conversations', 2, '/conversations', undefined],
    ],
    [
      'one report',
      { unopenedReports: [report('r1')] },
      ['new', 'home.card.report', undefined, '/my-children/s1/reports/r1', undefined],
    ],
    [
      'an updated report',
      { unopenedReports: [report('r1', true)] },
      ['new', 'home.card.updatedReport', undefined, '/my-children/s1/reports/r1', undefined],
    ],
    [
      'several reports',
      { unopenedReports: [report('r1'), report('r2', true)] },
      ['new', 'home.card.reports', 2, '/my-children/s1', undefined],
    ],
    [
      'conversations and reports',
      {
        unopenedConversations: [conversation('c1')],
        unopenedReports: [report('r1'), report('r2')],
      },
      ['new', 'home.card.news', 3, '/conversations', undefined],
    ],
    [
      'a report that answers a request',
      { unopenedConversations: [conversation('c1', false)], unopenedReports: [report('r1')] },
      ['new', 'home.card.report', undefined, '/my-children/s1/reports/r1', undefined],
    ],
    [
      'a report that answers a request, with a message in another conversation',
      {
        unopenedConversations: [conversation('c1', false), conversation('c2')],
        unopenedReports: [report('r1')],
      },
      ['new', 'home.card.news', 2, '/conversations', undefined],
    ],
    [
      'questions',
      { parentItemsToAnswer: questions },
      ['asked', 'home.card.questions', 3, '/my-children/s1', 'questions'],
    ],
    [
      'one activity request',
      { activitiesToDo: [request('c8', 2)] },
      ['asked', 'home.card.activities', 2, '/conversations/c8', undefined],
    ],
    [
      'several activity requests',
      { activitiesToDo: [request('c8', 2), request('c9', 1)] },
      ['asked', 'home.card.activities', 3, '/conversations', undefined],
    ],
    [
      'questions and activities',
      { parentItemsToAnswer: questions, activitiesToDo: [request('c8', 2)] },
      ['asked', 'home.card.askedThings', 5, '/my-children/s1', 'questions'],
    ],
  ])('have one line for %s', (_, data, line) => {
    expect(linesWith(data)).toEqual([line]);
  });

  it('have the next session last, which opens the week of that child', () => {
    const next = { day: '2026-04-07', service: { ar: 'النطق', en: 'Speech' } };
    const [first, second] = childCards({
      ...nothing,
      parentItemsToAnswer: questions,
      nextSessions: [
        { ...next, studentId: 's2' },
        { ...next, studentId: 's1', day: '2026-04-08' },
      ],
    });
    expect(first.lines.map((l) => l.key)).toEqual(['asked', 'week']);
    expect(first.lines[1]).toEqual({
      ...{ key: 'week', link: ['/my-children', 's1', 'week'] },
      session: { ...next, studentId: 's1', day: '2026-04-08' },
    });
    expect(second.lines.map((l) => l.session?.day)).toEqual(['2026-04-07']);
  });

  it('have what is new first, then what is asked, however much there is', () => {
    const lines = linesWith({
      unopenedConversations: [conversation('c1'), conversation('c2')],
      unopenedReports: [report('r1'), report('r2')],
      parentItemsToAnswer: questions,
      activitiesToDo: [request('c8', 2), request('c9', 1)],
    });
    expect(lines.map(([key, , n]) => [key, n])).toEqual([
      ['new', 4],
      ['asked', 6],
    ]);
  });
});
