import { QUESTIONS_FRAGMENT } from '@core';
import { HomeData, MyChild } from './models';

/** What is new to the guardian, what the school asks of them, and what comes this week. In this order on the card. */
export type ChildLineKey = 'new' | 'asked' | 'week';

/** One thing a line says, which opens its own page. */
export interface ChildLineItem {
  textKey: string;
  /** The number in the text. */
  n?: number;
  /** The text has a key for each plural form of the language. */
  isPlural?: boolean;
  /** The first and the last day that it is about. */
  period?: { from: string; to: string };
  /** What it is called, for a screen reader: two of them can have the same text. */
  title?: string;
  link: string[];
  fragment?: string;
}

export interface ChildLine {
  key: ChildLineKey;
  items: ChildLineItem[];
}

export interface ChildCard {
  child: MyChild;
  /** At most three. One with nothing to say is left out. */
  lines: ChildLine[];
}

/** The card of each child, from every part the guardian received. */
export function childCards(data: HomeData): ChildCard[] {
  return data.children.map((child) => {
    const lines: ChildLine[] = [
      { key: 'new', items: newItems(data, child.studentId) },
      { key: 'asked', items: askedItems(data, child.studentId) },
      // The next session comes here (ticket 97).
      { key: 'week', items: [] },
    ];
    return { child, lines: lines.filter((line) => line.items.length) };
  });
}

function newItems(data: HomeData, studentId: string): ChildLineItem[] {
  const conversations = data.unopenedConversations.filter((c) => c.studentId === studentId);
  const items: ChildLineItem[] = [];
  if (conversations.length) {
    items.push({
      textKey: 'home.card.conversations',
      n: conversations.length,
      isPlural: true,
      link:
        conversations.length === 1
          ? ['/conversations', conversations[0].conversationId]
          : ['/conversations'],
    });
  }
  for (const report of data.unopenedReports) {
    if (report.studentId !== studentId) continue;
    items.push({
      textKey: report.isUpdated ? 'home.card.updatedReport' : 'home.card.report',
      period: { from: report.firstDay, to: report.lastDay },
      link: ['/my-children', studentId, 'reports', report.reportId],
    });
  }
  return items;
}

function askedItems(data: HomeData, studentId: string): ChildLineItem[] {
  const items: ChildLineItem[] = [];
  const toAnswer = data.parentItemsToAnswer.find((p) => p.studentId === studentId)?.itemCount;
  if (toAnswer) {
    items.push({
      textKey: 'home.card.questions',
      n: toAnswer,
      link: ['/my-children', studentId],
      fragment: QUESTIONS_FRAGMENT,
    });
  }
  for (const request of data.activitiesToDo) {
    if (request.studentId !== studentId) continue;
    items.push({
      textKey: 'home.card.activities',
      n: request.count,
      title: request.title,
      link: ['/conversations', request.conversationId],
    });
  }
  return items;
}
