import type { RejectCode } from './ending-models';
import type { IepPerson, IepText } from './models';

/** What a session asks by its session forms, and its files (`IepSessionFileMessages.cs` of the API). */

export interface SessionQuestion {
  id: string;
  text: IepText;
  timing: 'BeforeSession' | 'DuringOrAfterSession';
  isRequired: boolean;
  answer: string | null;
  isMissing: boolean;
}

/** In the order of the buttons that add one. */
export const SESSION_FILE_KINDS = ['Photo', 'Video', 'Audio', 'ReportFile'] as const;
export type SessionFileKind = (typeof SESSION_FILE_KINDS)[number];

/** A file that the session needs before it is Complete. */
export interface RequiredSessionFile {
  /** Null when a session form requires it. */
  id: string | null;
  kind: SessionFileKind;
  /** Each that is required needs a file of its own. */
  isMissing: boolean;
  canRemove: boolean;
}

export interface SessionFile {
  id: string;
  kind: SessionFileKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  addedBy: IepPerson;
  addedAt: string;
  isAddedAfterSigning: boolean;
  /** They see it only while they read the session. */
  isShownToGuardian: boolean;
  canRemove: boolean;
  /** Null when it goes at once and without a word. `Decision`: with a reason, and a Supervisor decides. */
  removalNeeds: 'Reason' | 'Decision' | null;
  canShow: boolean;
}

/** That a file is to go from a signed session, whatever became of it. */
export interface SessionFileRemoval {
  id: string;
  /** Also once the file was removed. */
  fileId: string;
  /** Of a removed file that the caller can still open: a Supervisor, while its content is there. Else null. */
  fileName: string | null;
  kind: SessionFileKind;
  /** `Applied`: a Supervisor removed it. */
  status: 'Waiting' | 'Accepted' | 'Rejected' | 'Applied';
  by: IepPerson;
  at: string;
  reason: string;
  decidedBy: IepPerson | null;
  decidedAt: string | null;
  rejectReason: string | null;
  /** In its place when the system rejected it. */
  rejectCode: RejectCode | null;
  canDecide: boolean;
}

/** A file that the guardian is shown. */
export type GuardianSessionFile = Pick<
  SessionFile,
  'id' | 'kind' | 'fileName' | 'contentType' | 'sizeBytes'
>;
