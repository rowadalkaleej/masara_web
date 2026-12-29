import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { FileOpening } from '@shared';
import { Observable, map } from 'rxjs';
import {
  AccommodationOffer,
  AccommodationValues,
  IepPlacement,
  NewAccommodation,
  SessionFormOffer,
} from './accommodation-models';
import { IepActivation, TeamMeetingValues } from './activation-models';
import { ClassAccommodations, SeenAccommodations } from './class-view-models';
import { IepCompletion } from './ending-models';
import {
  AgeRangeChosen,
  GuardianPart,
  HistoryItem,
  Iep,
  IepPerson,
  IepPresentLevel,
  IepSettingsValues,
  IepStudent,
  IepSummary,
  IepText,
  NewPendingObjective,
  ObjectiveOffer,
  ObjectiveValues,
  ObjectiveWording,
  Page,
  SetUpOptions,
} from './models';
import { IepCarryOver } from './next-models';
import { IepPrint, IepPrinting } from './print-models';
import { ObjectiveChartData } from './progress-models';
import { ReviewValues } from './review-models';
import {
  BehaviourValues,
  ConsultationValues,
  FamilyContact,
  SectionName,
  TransitionActionValues,
  TransitionType,
} from './section-models';
import {
  ObjectiveTakenOver,
  ProviderChanged,
  ServiceOffer,
  SessionServiceValues,
  SupportServiceValues,
} from './service-models';
import {
  IepSession,
  IepSessionRecord,
  IepSessionWeek,
  MyStudentSessions,
  NotHeldReason,
  SessionNeedingAction,
  SessionRecordValues,
} from './session-models';
import { MyToday, MyWeek, SessionGroup } from './today-models';

type Versioned = Pick<Iep, 'id' | 'version'>;
/** The days of the sessions that whoever sends a change saw and lets go, one for each session. */
export type ConfirmedDays = readonly string[];

/** The notes of an IEP, with the end of their address. */
const NOTES = {
  'family-priorities': 'family-priorities',
  'student-views': 'student-views',
  'staff-note': 'medical-support/staff-note',
  medications: 'medical-support/medications',
} as const;
export type NoteKind = keyof typeof NOTES;
/** The files of an IEP, with the end of the address of the one it has now, and of all of them. */
const FILES = {
  classTimetable: { one: () => 'class-timetable', all: 'class-timetables' },
  signedCopy: { one: () => 'team-meeting/signed-copy', all: 'team-meeting/signed-copies' },
  reviewFile: { one: (reviewId: string) => `reviews/${reviewId}/file`, all: 'review-files' },
};
export type FileKind = keyof typeof FILES;
/** The two kinds of services, by the end of their address. */
export type ServiceKind = 'session-services' | 'support-services';

/** What is posted to a session, by the end of its address. */
type SessionStepPath =
  | 'start'
  | 'undo-start'
  | 'sign'
  | 'complete'
  | 'not-held'
  | 'set-back'
  | 'changes'
  | `changes/${string}/accept`
  | `changes/${string}/reject`;

const ifMatch = ({ version }: Versioned) => ({ headers: { 'If-Match': `"${version}"` } });

/** Nothing is confirmed before the API asks for it. */
const confirming = (confirmedDays?: ConfirmedDays) => (confirmedDays ? { confirmedDays } : {});

/** HTTP calls of the IEPs. Every change answers with the whole IEP as the caller may see it. */
@Injectable({ providedIn: 'root' })
export class IepApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/iep`;

  /** Every IEP of the student, the newest first. */
  ofStudent(studentId: string): Observable<IepSummary[]> {
    return this.http.get<IepSummary[]>(`${this.base}/students/${studentId}/ieps`);
  }

  /**
   * Who the student is, which the list of their IEPs does not say. The care team of Diagnosis has the same readers and does. Raises
   * no message when it fails.
   */
  student(studentId: string): Observable<IepStudent> {
    return this.http
      .get<{ student: IepStudent }>(`${this.root}/diagnosis/students/${studentId}/care-team`, {
        context: silentErrors(),
      })
      .pipe(map(({ student }) => student));
  }

  /** What a teacher of the student's group sees, and nothing else of the IEP. */
  classAccommodations(studentId: string): Observable<ClassAccommodations> {
    return this.http.get<ClassAccommodations>(`${this.base}/students/${studentId}/accommodations`);
  }

  /** Of the students in the groups of the caller who have accommodations. Those with news come first. */
  myClassAccommodations(): Observable<ClassAccommodations[]> {
    return this.http.get<ClassAccommodations[]>(`${this.base}/accommodations/mine`);
  }

  /** Raises no message when it fails: they stay marked as new, and nothing is lost. */
  markAccommodationsSeen(seen: readonly SeenAccommodations[]): Observable<void> {
    const url = `${this.base}/accommodations/mine/seen`;
    return this.http.post<void>(url, { seen }, { context: silentErrors() });
  }

  /** `isQuiet` raises no message when it fails. */
  iep(id: string, isQuiet = false): Observable<Iep> {
    return this.http.get<Iep>(this.url(id), isQuiet ? { context: silentErrors() } : {});
  }

  /** The newest first. */
  history(id: string, page: number, pageSize: number): Observable<Page<HistoryItem>> {
    return this.http.get<Page<HistoryItem>>(`${this.url(id)}/history`, {
      params: { page, pageSize },
    });
  }

  /** Only for who may change the IEP. */
  setUpOptions(id: string): Observable<SetUpOptions> {
    return this.http.get<SetUpOptions>(`${this.url(id)}/set-up`);
  }

  /** The template stays: only `useTemplate` switches it. */
  chooseAgeRange(iep: Versioned, ageRangeId: string): Observable<AgeRangeChosen> {
    return this.http.put<AgeRangeChosen>(
      `${this.url(iep.id)}/age-range`,
      { ageRangeId },
      ifMatch(iep),
    );
  }

  useTemplate(iep: Versioned, templateId: string): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/template`, { templateId }, ifMatch(iep));
  }

  start(iep: Versioned): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/start`, null, ifMatch(iep));
  }

  changeSettings(iep: Versioned, settings: IepSettingsValues): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/settings`, { settings }, ifMatch(iep));
  }

  changePresentLevel(
    iep: Versioned,
    levelId: string,
    texts: Pick<IepPresentLevel, 'strengths' | 'needs'>,
  ): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/present-levels/${levelId}`, texts, ifMatch(iep));
  }

  /** For a domain that has none. */
  addPresentLevel(
    iep: Versioned,
    level: Pick<IepPresentLevel, 'strengths' | 'needs'> & { domainId: string },
  ): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/present-levels`, level, ifMatch(iep));
  }

  /** The objectives linked to each of these points; without points, all that count for the student. */
  objectiveOffer(id: string, points: readonly string[]): Observable<ObjectiveOffer> {
    return this.http.get<ObjectiveOffer>(`${this.url(id)}/objective-offer`, { params: { points } });
  }

  /** What the results of an objective of the IEP were over time. */
  objectiveChart(id: string, objectiveId: string): Observable<ObjectiveChartData> {
    return this.http.get<ObjectiveChartData>(`${this.url(id)}/objectives/${objectiveId}/chart`);
  }

  /** `objectiveId` is that of the catalog. */
  addObjective(iep: Versioned, objectiveId: string, pointIds: readonly string[]): Observable<Iep> {
    const picked = { objectiveId, pointIds };
    return this.http.post<Iep>(`${this.url(iep.id)}/objectives`, picked, ifMatch(iep));
  }

  writeObjective(iep: Versioned, written: NewPendingObjective): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/pending-objectives`, written, ifMatch(iep));
  }

  /**
   * @param reason Why the target changes, where the API asks for it.
   * @param answersFlagId The review flag that another target or mastery rule answers.
   */
  changeObjective(
    iep: Versioned,
    id: string,
    objective: ObjectiveValues,
    reason?: string,
    answersFlagId?: string,
  ): Observable<Iep> {
    const body = { objective, ...(reason && { reason }), ...(answersFlagId && { answersFlagId }) };
    return this.http.put<Iep>(this.objective(iep, id), body, ifMatch(iep));
  }

  /** Answers a review flag with what will be tried, or dismisses it. */
  noteOnFlag(
    iep: Versioned,
    id: string,
    flagId: string,
    action: 'answer' | 'dismiss',
    note: string,
  ): Observable<Iep> {
    const url = `${this.objective(iep, id)}/review-flags/${flagId}/${action}`;
    return this.http.post<Iep>(url, { note }, ifMatch(iep));
  }

  /** One that was rejected is sent again by it. */
  changeWording(iep: Versioned, id: string, wording: ObjectiveWording): Observable<Iep> {
    return this.http.put<Iep>(`${this.objective(iep, id)}/wording`, { wording }, ifMatch(iep));
  }

  changeResponsible(iep: Versioned, id: string, userId: string): Observable<Iep> {
    return this.http.put<Iep>(`${this.objective(iep, id)}/responsible`, { userId }, ifMatch(iep));
  }

  correctBaseline(
    iep: Versioned,
    id: string,
    corrected: { baseline: number; baselineOn: string; reason: string },
  ): Observable<Iep> {
    return this.http.put<Iep>(`${this.objective(iep, id)}/baseline`, corrected, ifMatch(iep));
  }

  stopObjective(iep: Versioned, id: string, reason: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.objective(iep, id)}/stop`, { reason }, ifMatch(iep));
  }

  /** `reason` can be null of one that is Rule met. */
  masterObjective(iep: Versioned, id: string, reason: string | null): Observable<Iep> {
    return this.http.post<Iep>(`${this.objective(iep, id)}/master`, { reason }, ifMatch(iep));
  }

  /** A Mastered one is in progress again. */
  reopenObjective(iep: Versioned, id: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.objective(iep, id)}/reopen`, null, ifMatch(iep));
  }

  approveObjective(iep: Versioned, id: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.objective(iep, id)}/approve`, null, ifMatch(iep));
  }

  rejectObjective(iep: Versioned, id: string, reason: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.objective(iep, id)}/reject`, { reason }, ifMatch(iep));
  }

  /** Takes it off a Draft, or withdraws a Pending one. */
  removeObjective(iep: Versioned, id: string): Observable<Iep> {
    return this.http.delete<Iep>(this.objective(iep, id), ifMatch(iep));
  }

  serviceOffer(id: string): Observable<ServiceOffer> {
    return this.http.get<ServiceOffer>(`${this.url(id)}/services/offer`);
  }

  /** The staff of the student's branch, by name: who can be responsible for a support service. */
  branchStaff(id: string, search: string, pageSize: number): Observable<Page<IepPerson>> {
    return this.http.get<Page<IepPerson>>(`${this.url(id)}/services/staff`, {
      params: { search, page: 1, pageSize },
    });
  }

  addSessionService(
    iep: Versioned,
    service: SessionServiceValues & { providerId: string },
  ): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/session-services`, service, ifMatch(iep));
  }

  changeSessionService(
    iep: Versioned,
    id: string,
    service: SessionServiceValues,
    confirmedDays?: ConfirmedDays,
  ): Observable<Iep> {
    const body = { ...service, ...confirming(confirmedDays) };
    return this.http.put<Iep>(this.service(iep, 'session-services', id), body, ifMatch(iep));
  }

  /** Null goes back to the calculated one. */
  setTotalSessions(
    iep: Versioned,
    id: string,
    totalSessions: number | null,
    confirmedDays?: ConfirmedDays,
  ): Observable<Iep> {
    const url = `${this.service(iep, 'session-services', id)}/total`;
    const body = { totalSessions, ...confirming(confirmedDays) };
    return this.http.put<Iep>(url, body, ifMatch(iep));
  }

  /** One more session for a service of an Active IEP. */
  addExtraSession(iep: Versioned, id: string): Observable<Iep> {
    const url = `${this.service(iep, 'session-services', id)}/sessions`;
    return this.http.post<Iep>(url, null, ifMatch(iep));
  }

  /** With the provider that it has, it only hands over objectives. */
  changeProvider(
    iep: Versioned,
    id: string,
    providerId: string,
    takenOver: readonly ObjectiveTakenOver[] = [],
  ): Observable<ProviderChanged> {
    const url = `${this.service(iep, 'session-services', id)}/provider`;
    return this.http.put<ProviderChanged>(url, { providerId, takenOver }, ifMatch(iep));
  }

  /** `endDate` is its last day. */
  endService(
    iep: Versioned,
    kind: ServiceKind,
    id: string,
    endDate: string,
    confirmedDays?: ConfirmedDays,
  ): Observable<Iep> {
    const body = { endDate, ...confirming(confirmedDays) };
    return this.http.post<Iep>(`${this.service(iep, kind, id)}/end`, body, ifMatch(iep));
  }

  /** Takes it off a Draft. */
  removeService(iep: Versioned, kind: ServiceKind, id: string): Observable<Iep> {
    return this.http.delete<Iep>(this.service(iep, kind, id), ifMatch(iep));
  }

  addSupportService(iep: Versioned, service: SupportServiceValues): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/support-services`, service, ifMatch(iep));
  }

  changeSupportService(iep: Versioned, id: string, service: SupportServiceValues): Observable<Iep> {
    return this.http.put<Iep>(this.service(iep, 'support-services', id), service, ifMatch(iep));
  }

  /** It is not part of the IEP until a Supervisor approves it. */
  suggestSupportService(iep: Versioned, service: SupportServiceValues): Observable<Iep> {
    const url = `${this.url(iep.id)}/suggestions/support-services`;
    return this.http.post<Iep>(url, service, ifMatch(iep));
  }

  approveSuggestion(iep: Versioned, id: string): Observable<Iep> {
    const url = `${this.url(iep.id)}/suggestions/${id}/approve`;
    return this.http.post<Iep>(url, null, ifMatch(iep));
  }

  rejectSuggestion(iep: Versioned, id: string, reason: string | null): Observable<Iep> {
    const url = `${this.url(iep.id)}/suggestions/${id}/reject`;
    return this.http.post<Iep>(url, { reason }, ifMatch(iep));
  }

  /** Without a text the note is taken away. */
  changeNote(iep: Versioned, note: NoteKind, text: string | null): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/${NOTES[note]}`, { text }, ifMatch(iep));
  }

  accommodationOffer(id: string): Observable<AccommodationOffer> {
    return this.http.get<AccommodationOffer>(`${this.url(id)}/accommodations/offer`);
  }

  addAccommodation(iep: Versioned, added: NewAccommodation): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/accommodations`, added, ifMatch(iep));
  }

  /** It stays the same entry of the catalog. */
  changeAccommodation(
    iep: Versioned,
    id: string,
    accommodation: AccommodationValues,
  ): Observable<Iep> {
    const url = `${this.url(iep.id)}/accommodations/${id}`;
    return this.http.put<Iep>(url, accommodation, ifMatch(iep));
  }

  removeAccommodation(iep: Versioned, id: string): Observable<Iep> {
    return this.http.delete<Iep>(`${this.url(iep.id)}/accommodations/${id}`, ifMatch(iep));
  }

  /** It is not part of the IEP until a Supervisor approves it. */
  suggestAccommodation(iep: Versioned, suggested: NewAccommodation): Observable<Iep> {
    const url = `${this.url(iep.id)}/suggestions/accommodations`;
    return this.http.post<Iep>(url, suggested, ifMatch(iep));
  }

  /** It takes the place of the one before, with all its values. */
  choosePlacement(iep: Versioned, placement: IepPlacement): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/placement`, placement, ifMatch(iep));
  }

  /** Only for who may change the IEP. */
  sessionFormOffer(id: string): Observable<SessionFormOffer> {
    return this.http.get<SessionFormOffer>(`${this.url(id)}/session-forms/offer`);
  }

  /** `sessionFormId` is that of the catalog. */
  addSessionForm(iep: Versioned, sessionFormId: string): Observable<Iep> {
    return this.http.post<Iep>(
      `${this.url(iep.id)}/session-forms`,
      { sessionFormId },
      ifMatch(iep),
    );
  }

  /** `id` is that of the form on the IEP. */
  removeSessionForm(iep: Versioned, id: string): Observable<Iep> {
    return this.http.delete<Iep>(`${this.url(iep.id)}/session-forms/${id}`, ifMatch(iep));
  }

  /** One that is there is replaced and kept. `of` is the id of what it belongs to, when an IEP can have several. */
  attachFile(iep: Versioned, kind: FileKind, of: string, file: File): Observable<Iep> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.put<Iep>(`${this.url(iep.id)}/${FILES[kind].one(of)}`, form, ifMatch(iep));
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  file(id: string, kind: FileKind, fileId: string): Observable<Blob> {
    return this.http.get(`${this.url(id)}/${FILES[kind].all}/${fileId}/file`, {
      responseType: 'blob',
    });
  }

  /** The photo that a guardian added to a done mark of the family role. */
  doneMarkPhoto(id: string, markId: string): Observable<Blob> {
    return this.http.get(`${this.url(id)}/family-role/done-marks/${markId}/photo`, {
      responseType: 'blob',
    });
  }

  /** Who opened the file and when, the newest first. For Supervisors only. */
  fileOpenings(id: string, kind: FileKind, fileId: string): Observable<FileOpening[]> {
    return this.http.get<FileOpening[]>(`${this.url(id)}/${FILES[kind].all}/${fileId}/openings`);
  }

  /** How a Draft stands. Only for who may activate it. */
  activation(id: string): Observable<IepActivation> {
    return this.http.get<IepActivation>(`${this.url(id)}/activation`);
  }

  /** `endsIepId` is the Active IEP that is completed with it, required while there is one. */
  activate(
    iep: Versioned,
    confirmed: { endDate: string; guardianSees: GuardianPart[]; endsIepId?: string },
  ): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/activate`, confirmed, ifMatch(iep));
  }

  /** @param confirmedSessions For an earlier day: how many sessions the user was told lose their day. */
  changeEndDate(iep: Versioned, endDate: string, confirmedSessions?: number): Observable<Iep> {
    const body = { endDate, ...(confirmedSessions !== undefined && { confirmedSessions }) };
    return this.http.put<Iep>(`${this.url(iep.id)}/end-date`, body, ifMatch(iep));
  }

  /** Without `endAnyway` a Draft or an Incomplete session refuses it. */
  complete(iep: Versioned, endAnyway: boolean): Observable<IepCompletion> {
    const url = `${this.url(iep.id)}/complete`;
    return this.http.post<IepCompletion>(url, { endAnyway }, ifMatch(iep));
  }

  /** Ends a Draft or an Active IEP as Cancelled. */
  cancel(iep: Versioned, reason: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/cancel`, { reason }, ifMatch(iep));
  }

  /** Has a new Draft made from the last approved diagnosis of the student. */
  makeDraft(studentId: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.base}/students/${studentId}/ieps`, null);
  }

  /** Whether `makeDraft` can be used, for a student without any IEP to say it. */
  newDraft(studentId: string): Observable<{ canMake: boolean }> {
    return this.http.get<{ canMake: boolean }>(`${this.base}/students/${studentId}/ieps/new-draft`);
  }

  /** Makes the next IEP, a Draft, from an Active one. That one does not change, so it is sent without a version. */
  prepareNext(id: string): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(id)}/next`, null);
  }

  /** The objectives of the earlier IEP that can go on. Only for who may change the Draft. */
  carryOver(id: string): Observable<IepCarryOver> {
    return this.http.get<IepCarryOver>(`${this.url(id)}/carry-over`);
  }

  /** The ids are those on the earlier IEP. An empty list says that none goes on. */
  carryObjectivesOver(iep: Versioned, objectiveIds: readonly string[]): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/carry-over`, { objectiveIds }, ifMatch(iep));
  }

  /** Makes an IEP that ended the Active one again. */
  reopen(iep: Versioned, reopened: { reason: string; endDate: string }): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/reopen`, reopened, ifMatch(iep));
  }

  /**
   * The school week of this day, or that of today without one. For a day outside the weeks of the IEP the answer is its first or
   * last week. `isQuiet` raises no message when it fails.
   */
  sessionWeek(id: string, day: string | null, isQuiet = false): Observable<IepSessionWeek> {
    return this.http.get<IepSessionWeek>(`${this.url(id)}/sessions`, {
      params: day ? { week: day } : {},
      ...(isQuiet ? { context: silentErrors() } : {}),
    });
  }

  /** The sessions of a service that have no day, by number. */
  undatedSessions(
    id: string,
    serviceId: string,
    page: number,
    pageSize: number,
  ): Observable<Page<IepSession>> {
    const url = `${this.url(id)}/session-services/${serviceId}/sessions/undated`;
    return this.http.get<Page<IepSession>>(url, { params: { page, pageSize } });
  }

  /**
   * Null takes the day away. It goes by the version of the session, and that of the IEP stays.
   * @param silent The caller says itself why it was refused.
   * @param holderId Who holds it on that day, when who holds it now cannot. Left out, that stays as it is.
   */
  setPlannedDate(
    session: Versioned,
    plannedDate: string | null,
    silent = false,
    holderId: string | null = null,
  ): Observable<IepSession> {
    const url = `${this.base}/sessions/${session.id}/planned-date`;
    return this.http.put<IepSession>(
      url,
      { plannedDate, ...(holderId && { holderId }) },
      { ...ifMatch(session), ...(silent && { context: silentErrors() }) },
    );
  }

  /** The students with whom the caller has sessions on an Active IEP. */
  mySessions(page: number, pageSize: number): Observable<Page<MyStudentSessions>> {
    return this.http.get<Page<MyStudentSessions>>(`${this.base}/sessions/mine`, {
      params: { page, pageSize },
    });
  }

  /** The caller's sessions that need recording, then their Drafts, and then the Incomplete ones. */
  mySessionsNeedingAction(page: number, pageSize: number): Observable<Page<SessionNeedingAction>> {
    return this.http.get<Page<SessionNeedingAction>>(`${this.base}/sessions/mine/needing-action`, {
      params: { page, pageSize },
    });
  }

  /** The Today list of the caller. It raises no message when it fails: the pages that show it go on without it. */
  myToday(): Observable<MyToday> {
    return this.http.get<MyToday>(`${this.base}/sessions/mine/today`, { context: silentErrors() });
  }

  /** The caller's own sessions in the school week of this day, or that of today without one. The page says it when it fails. */
  myWeek(day: string | null): Observable<MyWeek> {
    return this.http.get<MyWeek>(`${this.base}/sessions/mine/week`, {
      params: day ? { week: day } : {},
      context: silentErrors(),
    });
  }

  /**
   * With what is recorded in it. This call and those that change the record raise no message when they fail: the page of the session
   * says it itself, and tries again.
   */
  session(id: string): Observable<IepSessionRecord> {
    return this.http.get<IepSessionRecord>(this.recorded(id), { context: silentErrors() });
  }

  /** It is held today and runs. With `alreadyHeld` it took place before, and nothing runs. */
  startSession(session: Versioned, alreadyHeld: boolean): Observable<IepSessionRecord> {
    return this.stepOf(session, 'start', alreadyHeld ? { alreadyHeld } : null);
  }

  /** The sessions of a group that the caller may record. The page says it when it fails, as for one session. */
  sessionGroup(id: string): Observable<SessionGroup> {
    return this.http.get<SessionGroup>(this.group(id), { context: silentErrors() });
  }

  /** Every Planned one of the group is held today and runs, or none. */
  startSessionGroup(id: string): Observable<SessionGroup> {
    return this.http.post<SessionGroup>(`${this.group(id)}/start`, null, {
      context: silentErrors(),
    });
  }

  /** It is Planned again. */
  undoSessionStart(session: Versioned): Observable<IepSessionRecord> {
    return this.stepOf(session, 'undo-start', null);
  }

  /** With `keepRunning` when the page saves by itself. Without it the session is saved for later. */
  recordSession(
    session: Versioned,
    record: SessionRecordValues,
    keepRunning: boolean,
  ): Observable<IepSessionRecord> {
    return this.http.put<IepSessionRecord>(
      `${this.recorded(session.id)}/record`,
      { record, keepRunning },
      { ...ifMatch(session), context: silentErrors() },
    );
  }

  /** With `finishLater` it is Incomplete while something is missing. Without it that refuses the signature. */
  signSession(
    session: Versioned,
    record: SessionRecordValues,
    finishLater: boolean,
  ): Observable<IepSessionRecord> {
    return this.stepOf(session, 'sign', { record, finishLater });
  }

  /** "Save and complete" of an Incomplete one. */
  completeSession(session: Versioned, record: SessionRecordValues): Observable<IepSessionRecord> {
    return this.stepOf(session, 'complete', { record });
  }

  /** `text` is what `Other` needs, and no other reason takes. */
  markNotHeld(
    session: Versioned,
    reason: NotHeldReason,
    text: string | null,
  ): Observable<IepSessionRecord> {
    return this.stepOf(session, 'not-held', { reason, text });
  }

  /** One that somebody marked as Not held is Planned again. */
  setSessionBack(session: Versioned): Observable<IepSessionRecord> {
    return this.stepOf(session, 'set-back', null);
  }

  /** Who holds it in place of the provider; null for nobody. */
  setSubstitute(session: Versioned, userId: string | null): Observable<IepSessionRecord> {
    return this.settingOf(session, 'substitute', { userId });
  }

  /** Hides it from the guardians, or shows it again. */
  setSessionGuardianView(session: Versioned, isHidden: boolean): Observable<IepSessionRecord> {
    return this.settingOf(session, 'guardian-view', { isHidden });
  }

  /** Changes a Complete session at once, or proposes it: that is up to who sends it. */
  changeSession(
    session: Versioned,
    record: SessionRecordValues,
    reason: string,
  ): Observable<IepSessionRecord> {
    return this.stepOf(session, 'changes', { record, reason });
  }

  acceptSessionChange(session: Versioned, changeId: string): Observable<IepSessionRecord> {
    return this.stepOf(session, `changes/${changeId}/accept`, null);
  }

  rejectSessionChange(
    session: Versioned,
    changeId: string,
    reason: string,
  ): Observable<IepSessionRecord> {
    return this.stepOf(session, `changes/${changeId}/reject`, { reason });
  }

  /** The Draft is gone. The audit log keeps the reason. */
  deleteDraft(iep: Versioned, reason: string): Observable<void> {
    return this.http.post<void>(`${this.url(iep.id)}/delete`, { reason }, ifMatch(iep));
  }

  /** All the parts that the guardian sees from now on. */
  changeGuardianView(iep: Versioned, guardianSees: GuardianPart[]): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/guardian-view`, { guardianSees }, ifMatch(iep));
  }

  /** Shows a Cancelled IEP to the guardian with the parts that were confirmed for it, or hides it again. */
  showCancelled(iep: Versioned, isShown: boolean): Observable<Iep> {
    const url = `${this.url(iep.id)}/guardian-view/cancelled`;
    return this.http.put<Iep>(url, { isShown }, ifMatch(iep));
  }

  /** What the printed page needs. The API logs each request as a print, so ask only when the user does. */
  print(id: string): Observable<IepPrint> {
    return this.http.get<IepPrint>(`${this.url(id)}/print`);
  }

  /** Who printed the IEP and when, the newest first. For Supervisors only. */
  printings(id: string): Observable<IepPrinting[]> {
    return this.http.get<IepPrinting[]>(`${this.url(id)}/printings`);
  }

  /** Records the one team meeting of the IEP, or corrects it. */
  saveTeamMeeting(iep: Versioned, meeting: TeamMeetingValues): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/team-meeting`, meeting, ifMatch(iep));
  }

  /** Without an `id` it is a new one, on an Active IEP. */
  saveReview(iep: Versioned, id: string | null, review: ReviewValues): Observable<Iep> {
    return this.saveEntry(iep, 'reviews', id, review);
  }

  /** The views and the file go with it. */
  removeReview(iep: Versioned, id: string): Observable<Iep> {
    return this.removeEntry(iep, 'reviews', id);
  }

  /** The caller adds their own view to a review, or changes it. */
  writeReviewView(iep: Versioned, reviewId: string, text: string): Observable<Iep> {
    const url = `${this.url(iep.id)}/reviews/${reviewId}/my-view`;
    return this.http.put<Iep>(url, { text }, ifMatch(iep));
  }

  /** Adds a hidden section. */
  addSection(iep: Versioned, section: SectionName): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/sections`, { section }, ifMatch(iep));
  }

  /** Hides a section again that was added by hand, while nobody wrote in it. */
  removeSection(iep: Versioned, section: SectionName): Observable<Iep> {
    return this.http.delete<Iep>(`${this.url(iep.id)}/sections/${section}`, ifMatch(iep));
  }

  /** Without an `id` it is a new one. */
  saveBehaviour(iep: Versioned, id: string | null, behaviour: BehaviourValues): Observable<Iep> {
    return this.saveEntry(iep, 'behaviour-plan', id, behaviour);
  }

  removeBehaviour(iep: Versioned, id: string): Observable<Iep> {
    return this.removeEntry(iep, 'behaviour-plan', id);
  }

  /** Starts the one transition plan of the IEP, or changes it. */
  saveTransitionPlan(
    iep: Versioned,
    plan: { type: TransitionType; expectedDate: string },
  ): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/transition-plan`, plan, ifMatch(iep));
  }

  /** Its actions go too. */
  removeTransitionPlan(iep: Versioned): Observable<Iep> {
    return this.http.delete<Iep>(`${this.url(iep.id)}/transition-plan`, ifMatch(iep));
  }

  /** Without an `id` it is a new one. */
  saveTransitionAction(
    iep: Versioned,
    id: string | null,
    action: TransitionActionValues,
  ): Observable<Iep> {
    return this.saveEntry(iep, 'transition-plan/actions', id, action);
  }

  tickTransitionAction(iep: Versioned, id: string, isDone: boolean): Observable<Iep> {
    const url = `${this.url(iep.id)}/transition-plan/actions/${id}/done`;
    return this.http.put<Iep>(url, { isDone }, ifMatch(iep));
  }

  removeTransitionAction(iep: Versioned, id: string): Observable<Iep> {
    return this.removeEntry(iep, 'transition-plan/actions', id);
  }

  changeFamilyContact(iep: Versioned, contact: FamilyContact): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/family-role`, contact, ifMatch(iep));
  }

  /** `objectiveId` is that of the objective on the IEP. */
  addFamilyPractice(
    iep: Versioned,
    practice: { objectiveId: string; instruction: IepText },
  ): Observable<Iep> {
    return this.saveEntry(iep, 'family-role/practices', null, practice);
  }

  changeFamilyPractice(iep: Versioned, id: string, instruction: IepText): Observable<Iep> {
    return this.saveEntry(iep, 'family-role/practices', id, { instruction });
  }

  removeFamilyPractice(iep: Versioned, id: string): Observable<Iep> {
    return this.removeEntry(iep, 'family-role/practices', id);
  }

  /** Without an `id` it is a new one, on an Active IEP. */
  saveConsultation(
    iep: Versioned,
    id: string | null,
    consultation: ConsultationValues,
  ): Observable<Iep> {
    return this.saveEntry(iep, 'consultations', id, consultation);
  }

  removeConsultation(iep: Versioned, id: string): Observable<Iep> {
    return this.removeEntry(iep, 'consultations', id);
  }

  private saveEntry(
    iep: Versioned,
    list: string,
    id: string | null,
    body: object,
  ): Observable<Iep> {
    const url = `${this.url(iep.id)}/${list}`;
    return id
      ? this.http.put<Iep>(`${url}/${id}`, body, ifMatch(iep))
      : this.http.post<Iep>(url, body, ifMatch(iep));
  }

  private removeEntry(iep: Versioned, list: string, id: string): Observable<Iep> {
    return this.http.delete<Iep>(`${this.url(iep.id)}/${list}/${id}`, ifMatch(iep));
  }

  private stepOf(
    session: Versioned,
    step: SessionStepPath,
    body: object | null,
  ): Observable<IepSessionRecord> {
    return this.http.post<IepSessionRecord>(`${this.recorded(session.id)}/${step}`, body, {
      ...ifMatch(session),
      context: silentErrors(),
    });
  }

  private settingOf(
    session: Versioned,
    setting: 'substitute' | 'guardian-view',
    body: object,
  ): Observable<IepSessionRecord> {
    return this.http.put<IepSessionRecord>(`${this.recorded(session.id)}/${setting}`, body, {
      ...ifMatch(session),
      context: silentErrors(),
    });
  }

  private recorded(sessionId: string): string {
    return `${this.base}/sessions/${sessionId}`;
  }

  private group(id: string): string {
    return `${this.base}/sessions/groups/${id}`;
  }

  private objective(iep: Versioned, id: string): string {
    return `${this.url(iep.id)}/objectives/${id}`;
  }

  private service(iep: Versioned, kind: ServiceKind, id: string): string {
    return `${this.url(iep.id)}/${kind}/${id}`;
  }

  private url(id: string): string {
    return `${this.base}/ieps/${id}`;
  }
}
