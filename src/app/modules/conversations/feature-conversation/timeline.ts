import { ConversationDetails, ConversationLine, ConversationMessage } from '../data-access/models';

/** What stands in the conversation, one below the other: a message, or a line about a care team
 * member or an activity. */
export type TimelineEntry =
  | { id: string; message: ConversationMessage; line?: undefined }
  | { id: string; line: ConversationLine; message?: undefined };

/** Puts the lines among the messages by time. Both keep the order the API gave them in. */
export function timelineOf({ messages, lines }: ConversationDetails): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  let next = 0;
  const addLinesBefore = (time: number) => {
    for (; next < lines.length && Date.parse(lines[next].at) < time; next++) {
      entries.push({ id: lines[next].id, line: lines[next] });
    }
  };
  for (const message of messages) {
    addLinesBefore(Date.parse(message.sentAt));
    entries.push({ id: message.id, message });
  }
  addLinesBefore(Infinity);
  return entries;
}
