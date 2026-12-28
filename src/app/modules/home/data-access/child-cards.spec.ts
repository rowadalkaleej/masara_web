import { childCards } from './child-cards';
import { HomeData, MyChild } from './models';

const child = (studentId: string) => ({ studentId }) as MyChild;
const nothing = {
  children: [child('s1'), child('s2')],
  ...{ parentItemsToAnswer: [], activitiesToDo: [], unopenedReports: [] },
  unopenedConversations: [],
} as unknown as HomeData;

describe('the cards of a guardian', () => {
  it('are one for each child, in the order of the API', () => {
    expect(childCards(nothing)).toEqual([
      { child: child('s1'), lines: [] },
      { child: child('s2'), lines: [] },
    ]);
  });

  it('have at most three lines, what is new first, each with what is about that child', () => {
    const days = { firstDay: '2026-03-15', lastDay: '2026-06-15' };
    const report = { ...days, studentId: 's1', kind: 'OnDemand' as const, isUpdated: false };
    const [first, second] = childCards({
      ...nothing,
      parentItemsToAnswer: [{ studentId: 's1', itemCount: 3 }],
      activitiesToDo: [{ conversationId: 'c9', studentId: 's1', title: 'Week 1', count: 2 }],
      unopenedReports: [{ ...report, reportId: 'r1' }],
      unopenedConversations: [
        { conversationId: 'c1', studentId: 's1' },
        { conversationId: 'c2', studentId: 's2' },
        { conversationId: 'c3', studentId: 's1' },
      ],
    });
    expect(first.lines.map((l) => [l.key, l.items.map((i) => [i.textKey, i.n, i.link])])).toEqual([
      [
        'new',
        [
          ['home.card.conversations', 2, ['/conversations']],
          ['home.card.report', undefined, ['/my-children', 's1', 'reports', 'r1']],
        ],
      ],
      [
        'asked',
        [
          ['home.card.questions', 3, ['/my-children', 's1']],
          ['home.card.activities', 2, ['/conversations', 'c9']],
        ],
      ],
    ]);
    expect(second.lines.map((l) => [l.key, l.items.map((i) => i.link)])).toEqual([
      ['new', [['/conversations', 'c2']]],
    ]);
  });
});
