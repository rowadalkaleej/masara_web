export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export const EMPTY_PAGE: Page<never> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

export type ConversationKind =
  'Question' | 'ReportRequest' | 'ActivityRequest' | 'ReportDiscussion';
export type ConversationStatus = 'WaitingForSupervisor' | 'WaitingForGuardian' | 'Closed';
/** What a message's author wrote it as; the Head Supervisor writes as a Supervisor. */
export type AuthorRole = 'Guardian' | 'Supervisor' | 'CareTeamMember';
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
  /** It has waited for a Supervisor longer than the response time: a mark beside the status. For the Supervisors and the
   * Organization Administrator. */
  isOverdue?: boolean;
  /** The whole conversation was hidden: a mark beside the status, in place of the overdue one. Sent only to the
   * Head Supervisor. */
  isHidden?: boolean;
}

/** How many working days a Supervisor has to answer, for the whole school; null when nothing becomes overdue. */
export interface ResponseTime {
  workingDays: number | null;
  /** Sent back as `If-Match` with the next save; 0 while nobody has saved one. */
  version: number;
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
  /** Null for a guardian whose account was erased since. */
  author: ConversationPerson | null;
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
  /** Null when their account was erased since. */
  name: string | null;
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

/** One edit, delete or hide of a message, or an action of the Head Supervisor on the whole conversation. */
export interface ConversationAuditEntry {
  id: string;
  /** Null when it is about the whole conversation or about a report. */
  messageId: string | null;
  action:
    'Edited' | 'Deleted' | 'Hidden' | 'ConversationHidden' | 'ConversationMoved' | 'ReportRemoved';
  /** Null for a guardian whose account was erased since. */
  by: ConversationPerson | null;
  at: string;
  oldText: string;
  newText: string | null;
  /** The names of the files the message had. */
  fileNames: string[];
  /** Given with an action on the whole conversation. */
  reason: string | null;
  /** The student it was about before a move, and since. Only for `ConversationMoved`. */
  fromStudent?: ConversationStudent | null;
  toStudent?: ConversationStudent | null;
  /** The report that was removed from a report request. Only for `ReportRemoved`. */
  report?: { reportId: string; firstDay: string; lastDay: string } | null;
}

/** What an added care team member may do in the conversation. */
export type MemberPermission = 'Read' | 'ReadAndWrite';

/** A care team member who was added to the conversation and is in it now. */
export interface ConversationMember {
  user: ConversationPerson;
  permission: MemberPermission;
  addedBy: ConversationPerson;
  addedAt: string;
  /** False once they are off the care team or no longer work in the student's branch. They get the conversation back
   * when they return, unless they are removed. */
  hasAccess: boolean;
}

/** A line among the messages: a care team member was added or removed, a guardian marked an activity done or took the mark
 * off, or a Supervisor answered a report request with a report. */
export type ConversationLine = MemberLine | ActivityLine | ReportLine;

interface LineBase {
  id: string;
  /** Null for a guardian whose account was erased since. */
  by: ConversationPerson | null;
  at: string;
}

export interface MemberLine extends LineBase {
  kind: 'MemberAdded' | 'MemberRemoved';
  person: ConversationPerson;
}

export interface ActivityLine extends LineBase {
  kind: 'ActivityDone' | 'ActivityUndone';
  activity: {
    activityId: string;
    objective: SentText;
    /** Null without one, and once the mark was taken off, like the photo. */
    note: string | null;
    photo: ConversationAttachment | null;
  };
}

/** A progress report that is linked to a report request. Removed from it, it has no line any more. */
export interface ReportLine extends LineBase {
  kind: 'ReportLinked';
  person: null;
  report: LinkedReport;
}

export interface LinkedReport {
  /** That of the newest version. */
  reportId: string;
  /** Its period, with `lastDay`. */
  firstDay: string;
  lastDay: string;
  /** The guardians no longer read the report. The conversation goes on. */
  isWithdrawn: boolean;
}

/** A text in Arabic, in English or in both. */
export interface SentText {
  ar: string | null;
  en: string | null;
}

/** An activity as it was sent to the guardians. */
export interface RequestedActivity {
  id: string;
  objectiveId: string;
  objective: SentText;
  instruction: SentText;
  /** A date without a time. */
  dueOn: string | null;
  /** Null while it is not done. */
  done: DoneMark | null;
}

export interface DoneMark {
  id: string;
  /** Null for a guardian whose account was erased since. */
  by: ConversationPerson | null;
  at: string;
  note: string | null;
  /** Read like the file of a message. */
  photo: ConversationAttachment | null;
}

/** What a conversation of the kind `ActivityRequest` has beside the others. */
export interface ActivityRequest {
  activities: RequestedActivity[];
  /** The caller marks activities done and takes marks off. */
  canMark: boolean;
  /** No mark changes any more. */
  isIepEnded: boolean;
}

/** The published progress report that a conversation of the kind `ReportDiscussion` is about. */
export interface ReportDiscussion {
  /** That of the newest version. */
  reportId: string;
  /** Its period, with `lastDay`. */
  firstDay: string;
  lastDay: string;
  /** Nobody writes about it any more, and the guardians no longer read the report. */
  isWithdrawn: boolean;
}

/** What a Supervisor can ask the guardians of a student to do. */
export interface ActivityOffer {
  iepId: string;
  student: ConversationStudent;
  /** In the student's branch: the first date an activity can have. */
  today: string;
  activities: OfferedActivity[];
}

export interface OfferedActivity {
  /** What an activity of the request is named by. */
  sourceId: string;
  /** From the catalog, and not in the family role. */
  isSuggested: boolean;
  objectiveId: string;
  objective: SentText;
  instruction: SentText;
}

export interface ActivityRequestInput {
  studentId: string;
  title: string;
  activities: { sourceId: string; instruction: SentText; dueOn: string | null }[];
  /** Empty for none. */
  message: string;
}

/** A conversation with all its messages, oldest first. */
export interface ConversationDetails {
  id: string;
  kind: ConversationKind;
  student: ConversationStudent;
  branchId: string;
  title: string;
  status: ConversationStatus;
  /** Null for a guardian whose account was erased since. */
  openedBy: ConversationPerson | null;
  openedAt: string;
  messages: ConversationMessage[];
  /** What the caller may do here, as the API works it out; no role or permission says so. Without canWrite they only
   * read. */
  canWrite: boolean;
  canHideMessages: boolean;
  canReadAudit: boolean;
  /** True while it is open. Only for the Supervisors. */
  canClose?: boolean;
  /** May add and remove care team members and change their permission. */
  canManageMembers: boolean;
  /** May hide the whole conversation or move it to another student: the Head Supervisor. */
  canActOnHistory: boolean;
  /** The whole conversation was hidden. True only for the Head Supervisor: nobody else opens it. */
  isHidden: boolean;
  /** The care team members who were added and not removed, those without access now too. Null for whoever may not manage
   * them. */
  members: ConversationMember[] | null;
  /** Oldest first, for everyone who reads the conversation. */
  lines: ConversationLine[];
  /** Every guardian with access. Only for the Supervisors. */
  presence?: GuardianPresence[];
  /** Only for that kind, which may have no message. */
  activityRequest?: ActivityRequest;
  /** Only for that kind. */
  reportDiscussion?: ReportDiscussion;
  /** True while the student is suspended: nobody writes in it then, and no guardian opens it. */
  isStudentSuspended?: boolean;
}

export interface QuestionInput {
  studentId: string;
  title: string;
  message: string;
}

export const TITLE_MAX_LENGTH = 150;
export const TEXT_MAX_LENGTH = 4000;
export const MAX_ACTIVITIES = 20;
export const INSTRUCTION_MAX_LENGTH = 2000;
/** Of an action on the history of a conversation. */
export const REASON_MAX_LENGTH = 500;

export const MB = 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 5;
/** The API's limits (`AttachmentLimits`), checked here first so a file too large never leaves the browser. */
export const ATTACHMENT_MAX_BYTES: Record<AttachmentKind, number> = {
  Image: 5 * MB,
  Pdf: 10 * MB,
  Audio: 20 * MB,
  Video: 50 * MB,
};

/** A student in a list to choose from (`GET students`). */
export interface StudentFound extends ConversationStudent {
  studentNumber: string;
}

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
