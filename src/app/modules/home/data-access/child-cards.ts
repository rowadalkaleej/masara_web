import { QUESTIONS_FRAGMENT } from '@core';
import { HomeData, HomePart, MyChild, NextSession } from './models';

/** What is new to the guardian, what the school asks of them, and what comes this week. In this order on the card. */
export type ChildLineKey = 'new' | 'asked' | 'week';

/** What a line says. It opens the one thing it is about, or a list when there are several. */
interface LineContent {
  /** Left out of a session: its day and its service are all there is to say. */
  textKey?: string;
  session?: NextSession;
  /** The number in the text. */
  n?: number;
  /** The text has a key for each plural form of the language. */
  isPlural?: boolean;
  /** The first and the last day that it is about. */
  period?: { from: string; to: string };
  link: string[];
  fragment?: string;
}

export interface ChildLine extends LineContent {
  key: ChildLineKey;
}

export interface ChildCard {
  child: MyChild;
  /** At most three. One with nothing to say is left out. */
  lines: ChildLine[];
}

/** The parts that the lines come from. */
const LINE_PARTS: readonly HomePart[] = [
  'parentItemsToAnswer',
  'activitiesToDo',
  'unopenedReports',
  'unopenedConversations',
  'nextSessions',
];

/** Whether a line can be missing, because a part could not be read. */
export function linesFailed(data: HomeData): boolean {
  return data.failed.some((part) => LINE_PARTS.includes(part));
}

/** The card of each child, from every part the guardian received. */
export function childCards(data: HomeData): ChildCard[] {
  return data.children.map((child) => {
    const contents: [ChildLineKey, LineContent | null][] = [
      ['new', whatIsNew(data, child.studentId)],
      ['asked', whatIsAsked(data, child.studentId)],
      ['week', whatComes(data, child.studentId)],
    ];
    return {
      child,
      lines: contents.flatMap(([key, content]) => (content ? [{ key, ...content }] : [])),
    };
  });
}

function whatIsNew(data: HomeData, studentId: string): LineContent | null {
  // A report that answers a request is among the reports, or was opened before it was linked and has no line.
  const conversations = data.unopenedConversations.filter(
    (c) => c.studentId === studentId && c.hasNewMessage,
  );
  const reports = data.unopenedReports.filter((r) => r.studentId === studentId);
  if (conversations.length && reports.length) {
    return {
      ...several('home.card.news', conversations.length + reports.length),
      // Each report has a task on the page too. The conversations have not.
      link: ['/conversations'],
    };
  }
  if (conversations.length) {
    const [first, ...more] = conversations;
    return {
      ...several('home.card.conversations', conversations.length),
      link: more.length ? ['/conversations'] : ['/conversations', first.conversationId],
    };
  }
  if (!reports.length) return null;
  const [first, ...more] = reports;
  if (more.length) {
    return {
      ...several('home.card.reports', reports.length),
      // Their page has a list of them.
      link: ['/my-children', studentId],
    };
  }
  return {
    textKey: first.isUpdated ? 'home.card.updatedReport' : 'home.card.report',
    period: { from: first.firstDay, to: first.lastDay },
    link: ['/my-children', studentId, 'reports', first.reportId],
  };
}

function whatIsAsked(data: HomeData, studentId: string): LineContent | null {
  const questions = data.parentItemsToAnswer.find((p) => p.studentId === studentId)?.itemCount ?? 0;
  const requests = data.activitiesToDo.filter((r) => r.studentId === studentId);
  const activities = requests.reduce((sum, r) => sum + r.count, 0);
  const toQuestions = { link: ['/my-children', studentId], fragment: QUESTIONS_FRAGMENT };
  if (questions && activities) {
    return { ...several('home.card.askedThings', questions + activities), ...toQuestions };
  }
  if (questions) return { textKey: 'home.card.questions', n: questions, ...toQuestions };
  if (!activities) return null;
  return {
    textKey: 'home.card.activities',
    n: activities,
    link:
      requests.length === 1 ? ['/conversations', requests[0].conversationId] : ['/conversations'],
  };
}

function whatComes(data: HomeData, studentId: string): LineContent | null {
  const session = data.nextSessions.find((s) => s.studentId === studentId);
  // It is in the week of today, which that page opens on.
  return session ? { session, link: ['/my-children', studentId, 'week'] } : null;
}

const several = (textKey: string, n: number) => ({ textKey, n, isPlural: true });
