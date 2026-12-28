import { AuthorRole, ConversationStatus, GuardianPresence } from './models';

/**
 * What the live connection tells (`GET conversations/live`). An event says what changed, never a message's text: that is
 * read through the normal requests. The connection keeps `keepAlive` and `closed` to itself.
 */
export type LiveEvent =
  /** Of every connection: what changes from now on is told, what changed before it is to be read. */
  | { name: 'connected'; data: { keepAliveSeconds: number } }
  | {
      name: 'messagePosted';
      data: { conversationId: string; messageId: string; lastMessageAt: string };
    }
  | {
      name: 'messageChanged';
      data: {
        conversationId: string;
        messageId: string;
        change: 'Edited' | 'Deleted' | 'Hidden';
      };
    }
  | {
      name: 'conversationOpened';
      data: {
        conversationId: string;
        /** Null when it was opened without a message. */
        messageId: string | null;
        status: ConversationStatus;
        lastMessageAt: string;
      };
    }
  | {
      name: 'statusChanged';
      data: { conversationId: string; status: ConversationStatus; lastMessageAt: string };
    }
  /** It has waited for a Supervisor longer than the response time. The Supervisors and the Organization Administrator are
   * told, a guardian is not. */
  | { name: 'conversationOverdue'; data: { conversationId: string } }
  /** A care team member was added or removed, or got another permission. */
  | { name: 'membersChanged'; data: { conversationId: string } }
  /** An activity was marked done, or its mark was taken off. */
  | { name: 'activitiesChanged'; data: { conversationId: string } }
  /** A report was linked to a report request, which moves the conversation up in the lists, or removed from it. */
  | { name: 'reportsChanged'; data: { conversationId: string; lastMessageAt: string } }
  /** It was hidden, or moved to another student, and the person can no longer open it. */
  | { name: 'conversationGone'; data: { conversationId: string } }
  | { name: 'typing'; data: LiveTyping }
  | { name: 'presence'; data: GuardianPresence }
  | { name: 'messagesRead'; data: LiveMessagesRead };

/** Somebody on the other side is writing. A guardian is told only that a Supervisor is. */
export interface LiveTyping {
  conversationId: string;
  role: AuthorRole;
  userId?: string;
  name?: string;
  nameEn?: string | null;
  /** Unless it is said again; 0 when they stopped. */
  forSeconds: number;
}

/** A guardian read the conversation up to and including `messageId`. */
export interface LiveMessagesRead {
  conversationId: string;
  messageId: string;
  userId: string;
  name: string;
  nameEn: string | null;
  readAt: string;
}

/** An object, so that a name that is missing here does not compile. */
const NAMES: Record<LiveEvent['name'], true> = {
  connected: true,
  messagePosted: true,
  messageChanged: true,
  conversationOpened: true,
  statusChanged: true,
  conversationOverdue: true,
  membersChanged: true,
  activitiesChanged: true,
  reportsChanged: true,
  conversationGone: true,
  typing: true,
  presence: true,
  messagesRead: true,
};

/** False for an event this app does not know, from a newer API. */
export function isLiveEvent(event: { name: string; data: unknown }): event is LiveEvent {
  return Object.hasOwn(NAMES, event.name);
}

/** Whether other conversations may wait for a Supervisor after it. Overdue ones waited already. */
export function changesWaiting(event: LiveEvent): boolean {
  return (
    event.name === 'conversationOpened' ||
    event.name === 'statusChanged' ||
    event.name === 'conversationGone'
  );
}

/** Whether a list of conversations may look different after it. */
export function changesLists(event: LiveEvent): boolean {
  return (
    event.name === 'connected' ||
    event.name === 'messagePosted' ||
    event.name === 'conversationOpened' ||
    event.name === 'statusChanged' ||
    event.name === 'conversationOverdue' ||
    // The person may be the one who was added or removed.
    event.name === 'membersChanged' ||
    event.name === 'reportsChanged' ||
    event.name === 'conversationGone'
  );
}
