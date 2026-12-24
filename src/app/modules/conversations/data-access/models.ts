export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export const EMPTY_PAGE: Page<never> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

export type ConversationKind = 'Question';
export type ConversationStatus = 'WaitingForSupervisor' | 'WaitingForGuardian';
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

export interface ConversationMessage {
  id: string;
  author: ConversationPerson;
  authorRole: AuthorRole;
  text: string;
  sentAt: string;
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
}

export interface QuestionInput {
  studentId: string;
  title: string;
  message: string;
}

export const TITLE_MAX_LENGTH = 150;
export const TEXT_MAX_LENGTH = 4000;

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
