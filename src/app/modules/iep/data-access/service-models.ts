import type { OfferedEntry } from './accommodation-models';
import type { RejectCode } from './ending-models';
import type { Iep, IepEntry, IepPerson, IepText, OwnTextState } from './models';

/** DTOs of the services of an IEP (`IepServiceMessages.cs` of the API). */

export const SESSION_MODES = ['Individual', 'Group'] as const;
export type SessionMode = (typeof SESSION_MODES)[number];
/** What the catalog says of an entry. With `Both`, whoever adds the service chooses. */
export type OfferedMode = SessionMode | 'Both';

/** What a service of either kind has: its days. A date that is null is that of the IEP. */
export interface ServiceDays {
  startDate: string | null;
  /** The last day. */
  endDate: string | null;
}

/** What a Supervisor sets on a session service. All of it is sent together. */
export interface SessionServiceValues extends ServiceDays {
  /** The entry of the catalog. */
  serviceId: string;
  sessionsPerWeek: number;
  sessionMinutes: number;
  mode: SessionMode;
}

/** A service given in regular sessions by one provider. */
export interface IepSessionService extends Omit<SessionServiceValues, 'serviceId'> {
  id: string;
  service: IepEntry;
  provider: IepPerson;
  /** What the catalog said when it was picked. */
  offeredMode: OfferedMode;
  /** Null while a date is not known and nobody set it by hand. */
  totalSessions: number | null;
  isTotalByHand: boolean;
  /** Those that somebody added to a calculated total, which has them in it. A total by hand grows instead. */
  extraSessions: number;
  /** Its last day has come. */
  hasEnded: boolean;
}

/** What a person writes on a support service. All of it is sent together. */
export interface SupportServiceValues extends ServiceDays {
  /** The entry of the catalog. */
  serviceId: string;
  goal: string;
  activities: string;
  /** Anyone from the staff of the branch. */
  responsibleId: string;
  outsideCentre: string | null;
}

export interface IepSuggestion {
  id: string;
  status: OwnTextState;
  suggestedBy: IepPerson;
  suggestedAt: string;
  /** Null while it waits, and when the system rejected it. */
  decidedBy: IepPerson | null;
  decidedAt: string | null;
  /** Why it was rejected, when somebody wrote it. */
  reason: string | null;
  /** In its place when the system rejected it. */
  rejectCode: RejectCode | null;
}

/** Help without sessions. */
export interface IepSupportService extends Omit<
  SupportServiceValues,
  'serviceId' | 'responsibleId'
> {
  id: string;
  service: IepEntry;
  responsible: IepPerson;
  hasEnded: boolean;
  /** Null when a Supervisor added it. */
  suggestion: IepSuggestion | null;
}

export interface IepMedicalSupport {
  /** What staff need to know. */
  staffNote: string | null;
  /** Names and doses. Not in the answer at all for who may not read them. */
  medications?: { text: string | null };
}

/** The services of an IEP. The ended ones stay in it, after those that run. */
export interface IepServices {
  sessionServices: IepSessionService[];
  supportServices: IepSupportService[];
  /** Not part of the IEP: they wait for a Supervisor, or one rejected them. */
  suggestedSupportServices: IepSupportService[];
  /** Who is responsible for objectives and gives no session service that runs. */
  responsibleWithoutService: IepPerson[];
  medicalSupport: IepMedicalSupport;
  canSuggest: boolean;
  /** The caller takes a service off this Draft. On an IEP that was ever Active a service is ended. */
  canRemove: boolean;
}

/** An entry of the catalog's Services list that can be put on the IEP. */
export interface OfferedService extends OfferedEntry {
  mode: OfferedMode;
  /** Null, like the sessions per week, for one that is meant to be given without sessions. */
  sessionMinutes: number | null;
  sessionsPerWeek: number | null;
}

/** The linked ones come first in both lists. */
export interface ServiceOffer {
  /** Those of the Age range of the IEP, and those of all ages. */
  services: OfferedService[];
  otherAgesCount: number;
  otherAges: OfferedService[];
}

/** Somebody is responsible for this objective from now on. */
export interface ObjectiveTakenOver {
  objectiveId: string;
  responsibleId: string;
}

export interface ProviderChanged {
  iep: Iep;
  /** Null when the provider stayed the same. */
  previousProvider: IepPerson | null;
  /** What the previous provider is still responsible for. */
  objectivesOfPrevious: { id: string; performance: IepText }[];
}
