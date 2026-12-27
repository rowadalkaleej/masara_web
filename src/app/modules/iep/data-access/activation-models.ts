import type { IepFile } from './accommodation-models';
import type { IepUnfinished } from './ending-models';
import type { GuardianPart, IepEntry, IepPerson } from './models';
import type { SectionName } from './section-models';

/** DTOs of the activation, of what the guardian sees and of the team meeting (`IepActivationMessages.cs` of the API). */

/** A part that a Draft still needs. A section is one when the settings require it and it has no entry. */
export type MissingPart =
  'Placement' | 'ApprovedObjective' | 'SessionService' | Exclude<SectionName, 'Consultation'>;

/** What stands in the way of activating a Draft. That the student left is no part of the IEP: nothing on it helps. */
export type Obstacle = MissingPart | 'StudentLeft';

/** An optional part that the IEP does without, or that the student is no longer Eligible. It blocks nothing. */
export interface IepActivationWarning {
  kind:
    | 'NoLongerEligible'
    | 'NoAccommodation'
    | 'NoSupportService'
    | 'NoConsultation'
    | 'UncoveredSpecialization';
  /** Only of `UncoveredSpecialization`. */
  specialization: IepEntry | null;
  /** Only of `NoLongerEligible`: the last approved educational diagnosis of the student. */
  diagnosis: { id: string; outcome: 'NotEligible' | 'UnderObservation' } | null;
}

export interface IepTermEnd {
  termId: string;
  nameAr: string;
  nameEn: string;
  endDate: string;
}

/** What a Supervisor sees before they activate a Draft, as things are now. */
export interface IepActivation {
  /** Today where the student's branch is. */
  startDate: string;
  /** What the length in the settings gives. Null when that is the end of the academic year, and none is current or it is over. */
  endDate: string | null;
  /** Those of the current academic year that are not past. */
  termEnds: IepTermEnd[];
  missing: Obstacle[];
  warnings: IepActivationWarning[];
  /** The Active IEP of the student, which the activation has to name. */
  activeIepId: string | null;
  /** The parts that are selected before somebody confirms, from the settings. */
  guardianSees: GuardianPart[];
  /** What the activation does to that IEP. Null when there is none. */
  ends: IepToEnd | null;
}

/** The Active IEP that is Completed when the next one is activated. */
export interface IepToEnd {
  id: string;
  startDate: string;
  endDate: string;
  /** What waits for a Supervisor on it. */
  rejected: IepUnfinished[];
  /** What else nobody has finished. It stays as it is. */
  unfinished: IepUnfinished[];
}

/** What the guardian sees of an IEP that was activated. */
export interface IepGuardianView {
  parts: GuardianPart[];
  /** The last time. */
  confirmedBy: IepPerson;
  confirmedAt: string;
  /** The caller changes it, also on an IEP that ended. */
  canChange: boolean;
  /** Only of a Cancelled IEP, which the guardian does not see until a Supervisor shows it. Null for the others. */
  isCancelledShown: boolean | null;
}

export interface TeamMeetingValues {
  heldOn: string;
  attendees: string;
}

export interface IepTeamMeeting extends TeamMeetingValues {
  recordedBy: IepPerson;
  recordedAt: string;
  signedCopy: IepFile | null;
  /** Those that were replaced, the newest first. Null for who may not open them. */
  earlierCopies: IepFile[] | null;
}

/** The limit is that of the API. */
export const ATTENDEES_MAX = 1000;
