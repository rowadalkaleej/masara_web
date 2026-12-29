import type { Iep, IepPerson, IepText } from './models';
import type { SectionName } from './section-models';

/** DTOs of the end of an IEP (`IepEndingMessages.cs` of the API). */

/** What waits for the decision of a Supervisor. Nothing else holds back that an IEP is completed by hand. */
export const WAITING_KINDS = [
  'PendingObjective',
  'SupportServiceSuggestion',
  'AccommodationSuggestion',
  'SessionChange',
  'SessionFileRemoval',
] as const;
/** Of these the page of the session says more, and the IEP does not say whether they still wait. */
type WaitingInSession = 'SessionChange' | 'SessionFileRemoval';
/** Sessions that nobody finished. */
export const SESSION_KINDS = ['DraftSession', 'IncompleteSession'] as const;

/** Something on an Active IEP that nobody has finished. */
export type IepUnfinished =
  | {
      kind:
        Exclude<(typeof WAITING_KINDS)[number], WaitingInSession> | 'ObjectiveWithoutResponsible';
      /** Of the objective or of the suggestion. */
      id: string;
      name: IepText;
      section: null;
    }
  | {
      kind: WaitingInSession | (typeof SESSION_KINDS)[number];
      /** Of the change, of the proposal to remove a file, or of the session. */
      id: string;
      /** Of the service. */
      name: IepText;
      section: null;
      sessionId: string;
      sessionNumber: number;
    }
  | { kind: 'EmptySection'; id: null; name: null; section: SectionName };

/** Where an Active IEP stands around its end date. */
export interface IepEnding {
  /** `Grace` after the end date: the IEP is still Active. */
  period: 'Notice' | 'Grace';
  /** Only in the notice period: 0 on the last day. */
  endsInDays: number | null;
  /** The day on which it is Completed by itself. */
  completesOn: string;
  unfinished: IepUnfinished[];
}

/** In which way an IEP ended. */
export interface IepEnded {
  /** `NextActivated`: it is Completed because `by` activated the next one. */
  how: 'ByItself' | 'ByHand' | 'Cancelled' | 'NextActivated';
  at: string;
  /** Null when it ended by itself. */
  by: IepPerson | null;
  /** Only of a cancelled one. */
  reason: string | null;
}

/** In place of a reason, when the system rejected something. */
export type RejectCode = 'IepEnded';

export interface IepCompletion {
  iep: Iep;
}
