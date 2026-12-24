export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export const EMPTY_PAGE: Page<never> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

export type ConversationKind = 'Question';
export type ConversationStatus = 'WaitingForSupervisor' | 'WaitingForGuardian' | 'Closed';
/** What a message's author wrote it as; the Head Supervisor writes as a Supervisor. */
export type AuthorRole = 'Guardian' | 'Supervisor';
/** The side a conversation is read from, which words its status. */
export type ConversationReader = 'guardian' | 'staff';

export interface ConversationStudent {
  id: string;
  fullNameAr: string;
  fullNameEn: string | null;
}

export interface ConversationPerson {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
}

export interface ConversationItem {
  id: string;
  kind: ConversationKind;
  student: ConversationStudent;
  title: string;
  status: ConversationStatus;
  openedAt: string;
  lastMessageAt: string;
}

/** A conversation in the branch inbox. */
export interface InboxItem extends ConversationItem {
  /** It has waited for a Supervisor longer than the response time: a mark beside the status. Only for the Supervisors. */
  isOverdue?: boolean;
}

/** How many working days a Supervisor has to answer, for the whole school; null when nothing becomes overdue. */
export interface ResponseTime {
  workingDays: number | null;
}

/** An overdue conversation of a branch (`GET conversations/branches/{id}/overdue`). */
export interface OverdueConversation {
  id: string;
  student: ConversationStudent;
  title: string;
  waitingSince: string;
}

export type AttachmentKind = 'Image' | 'Pdf' | 'Audio' | 'Video';

export interface ConversationAttachment {
  id: string;
  fileName: string;
  contentType: string;
  kind: AttachmentKind;
  /** In bytes. */
  size: number;
}

/** `Deleted` by its author, or `Hidden` by a Supervisor: a line is shown in its place. */
export type MessageState = 'Normal' | 'Edited' | 'Deleted' | 'Hidden';

export interface ConversationMessage {
  id: string;
  author: ConversationPerson;
  authorRole: AuthorRole;
  /** Null when deleted or hidden, empty when the message is only files. */
  text: string | null;
  sentAt: string;
  state: MessageState;
  editedAt: string | null;
  /** Empty when deleted or hidden. */
  attachments: ConversationAttachment[];
  /** The guardians who read it, the first one first. Only for the Supervisors, on the messages their side wrote. */
  readBy?: MessageReader[];
}

/** A guardian who read a message, and when they first did. */
export interface MessageReader {
  userId: string;
  name: string;
  nameEn: string | null;
  readAt: string;
}

/** Whether a guardian with access is online, and when they last were: null while online, and for someone who never was. */
export interface GuardianPresence {
  userId: string;
  name: string;
  nameEn: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
}

/** One edit, delete or hide of a message. */
export interface ConversationAuditEntry {
  id: string;
  messageId: string;
  action: 'Edited' | 'Deleted' | 'Hidden';
  by: ConversationPerson;
  at: string;
  oldText: string;
  newText: string | null;
  /** The names of the files the message had. */
  fileNames: string[];
  reason: string | null;
}

/** A conversation with all its messages, oldest first. */
export interface ConversationDetails {
  id: string;
  kind: ConversationKind;
  student: ConversationStudent;
  branchId: string;
  title: string;
  status: ConversationStatus;
  openedBy: ConversationPerson;
  openedAt: string;
  messages: ConversationMessage[];
  /** What the caller may do here, as the API works it out; no role or permission says so. Without canWrite they only
   * read. */
  canWrite: boolean;
  canHideMessages: boolean;
  canReadAudit: boolean;
  /** True while it is open. Only for the Supervisors. */
  canClose?: boolean;
  /** Every guardian with access. Only for the Supervisors. */
  presence?: GuardianPresence[];
}

export interface QuestionInput {
  studentId: string;
  title: string;
  message: string;
}

export const TITLE_MAX_LENGTH = 150;
export const TEXT_MAX_LENGTH = 4000;

export const MB = 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 5;
/** The API's limits (`AttachmentLimits`), checked here first so a file too large never leaves the browser. */
export const ATTACHMENT_MAX_BYTES: Record<AttachmentKind, number> = {
  Image: 5 * MB,
  Pdf: 10 * MB,
  Audio: 20 * MB,
  Video: 50 * MB,
};

/** One of the signed-in guardian's children (`GET students/my-children`). */
export interface MyChild {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
}

/** Whom the signed-in user is a Supervisor for (`GET identity/me/special-education-scope`). */
export interface MySpecialEducationScope {
  isHeadSupervisor: boolean;
  supervisorBranches: {
    id: string;
    code: string;
    nameAr: string;
    nameEn: string;
    isActive: boolean;
  }[];
}
