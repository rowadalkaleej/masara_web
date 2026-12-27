import type { IepEntry, IepPerson } from './models';
import type { IepSuggestion } from './service-models';

/** DTOs of the accommodations, the placement, the session forms and the class timetable (`IepSupportMessages.cs` of the API). */

export const ACCOMMODATION_TYPES = [
  'Curriculum',
  'TeachingMethod',
  'ClassroomEnvironment',
  'Homework',
  'Tests',
  'AssistiveTechnology',
] as const;
export type AccommodationType = (typeof ACCOMMODATION_TYPES)[number];

/** What a person sets on an accommodation. All of it is sent together. */
export interface AccommodationValues {
  forAllSubjects: boolean;
  /** None when it is for all subjects. */
  subjectIds: string[];
  note: string | null;
}

/** An accommodation that is added or suggested. */
export interface NewAccommodation extends AccommodationValues {
  /** The entry of the catalog. */
  accommodationId: string;
}

export interface IepAccommodation {
  id: string;
  accommodation: IepEntry;
  type: AccommodationType;
  forAllSubjects: boolean;
  subjects: IepEntry[];
  note: string | null;
  /** Null when a Supervisor added it. */
  suggestion: IepSuggestion | null;
}

export interface IepAccommodations {
  /** In the order of the types. */
  items: IepAccommodation[];
  /** Not part of the IEP: they wait for a Supervisor, or one rejected them. */
  suggested: IepAccommodation[];
  canSuggest: boolean;
}

/** An entry of the catalog that can be put on the IEP. */
export interface OfferedEntry extends IepEntry {
  /** Linked to a diagnosis of the student, or to something else that counts for them. */
  isLinked: boolean;
  /** None: it is for all ages. */
  ageRanges: IepEntry[];
}

export interface OfferedAccommodation extends OfferedEntry {
  type: AccommodationType;
}

/** The linked ones come first in both lists. */
export interface AccommodationOffer {
  /** Those of the Age range of the IEP, and those of all ages. */
  accommodations: OfferedAccommodation[];
  otherAgesCount: number;
  otherAges: OfferedAccommodation[];
}

export const PLACEMENT_KINDS = [
  'SpecialClass',
  'ResourceRoom',
  'PartialInclusion',
  'FullInclusion',
] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number];

/** Where the student mainly learns. The two other values are only of a partial inclusion, and optional there. */
export interface IepPlacement {
  kind: PlacementKind;
  /** In the regular class. */
  periodsPerWeek: number | null;
  /** The subjects or activities shared with the regular class. */
  sharedActivities: string | null;
}

export interface IepSessionForm {
  id: string;
  sessionForm: IepEntry;
  /** Null when the system attached it to the new Draft. */
  addedBy: IepPerson | null;
  addedAt: string;
}

export interface OfferedSessionForm extends OfferedEntry {
  /** Null on the shared default form only. */
  discipline: IepEntry | null;
}

/** The linked ones come first in both lists. */
export interface SessionFormOffer {
  sessionForms: OfferedSessionForm[];
  otherAgesCount: number;
  otherAges: OfferedSessionForm[];
}

/** A file on the IEP that can be replaced: the timetable of the regular class, the signed copy of the team meeting, or that of a review. */
export interface IepFile {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  attachedBy: IepPerson;
  attachedAt: string;
  /** Null for the one the IEP has now. */
  replacedAt: string | null;
}

/** The limits are those of the API. */
export const ACCOMMODATION_NOTE_MAX = 500;
export const SHARED_ACTIVITIES_MAX = 2000;
export const MAX_PERIODS_PER_WEEK = 100;
