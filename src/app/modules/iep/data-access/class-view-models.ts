import type { IepAccommodation } from './accommodation-models';

/** DTOs of the accommodations in class (`IepClassMessages.cs` of the API): all that the teachers of a student's group see. */

export interface ClassAccommodation extends Pick<
  IepAccommodation,
  'accommodation' | 'type' | 'forAllSubjects' | 'subjects' | 'note'
> {
  /** Since the caller last looked. Null when it is as they saw it. */
  mark: 'New' | 'Changed' | null;
}

export interface ClassAccommodations {
  student: { id: string; fullNameAr: string; fullNameEn: string | null };
  /** In the order of the types. Empty without an Active IEP too: the API does not say why. */
  accommodations: ClassAccommodation[];
  /** Null when there are none. It is sent back as it is once they were seen. */
  lastNewsAt: string | null;
}

/** Up to where the caller has seen the accommodations of a student. */
export interface SeenAccommodations {
  studentId: string;
  lastNewsAt: string;
}
