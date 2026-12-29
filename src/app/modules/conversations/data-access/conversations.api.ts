import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
// Loaded at start-up: only types from '@shared', whose barrel would bring every shared widget along.
import type { PageQuery } from '@shared';
import { Observable } from 'rxjs';
import {
  ActivityOffer,
  ActivityRequestInput,
  ConversationAuditEntry,
  ConversationDetails,
  ConversationItem,
  ConversationMember,
  ConversationMessage,
  ConversationPerson,
  ConversationStudent,
  InboxItem,
  MemberPermission,
  MyChild,
  MySpecialEducationScope,
  Page,
  QuestionInput,
  RequestedActivity,
  ResponseTime,
  StudentFound,
} from './models';

/** Typed access to `/api/v1/conversations`, and the Students and Identity reads its screens need. */
@Injectable({ providedIn: 'root' })
export class ConversationsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/conversations`;

  ask(question: QuestionInput, files: readonly File[] = []): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(
      `${this.base}/questions`,
      files.length ? toForm({ ...question }, files) : question,
    );
  }

  /** The students of the branch by name or number, for whoever starts a conversation as a Supervisor. */
  students(branchId: string, search: string, pageSize: number): Observable<Page<StudentFound>> {
    return this.http.get<Page<StudentFound>>(`${this.root}/students`, {
      params: toParams({ branchId, search, page: 1, pageSize }),
      context: silentErrors(),
    });
  }

  // The page of a new conversation shows why one of these two failed.
  /** The student, when a Supervisor can write to the guardians now. */
  studentToWriteAbout(studentId: string): Observable<ConversationStudent> {
    return this.http.get<ConversationStudent>(`${this.base}/questions/to-guardians`, {
      params: { studentId },
      context: silentErrors(),
    });
  }

  /** A Supervisor asks or tells the guardians something. */
  start(question: QuestionInput, files: readonly File[] = []): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(
      `${this.base}/questions/to-guardians`,
      files.length ? toForm({ ...question }, files) : question,
      { context: silentErrors() },
    );
  }

  // The form of an activity request shows why one of these two failed.
  activityOffer(studentId: string): Observable<ActivityOffer> {
    return this.http.get<ActivityOffer>(`${this.base}/activity-requests/offer`, {
      params: { studentId },
      context: silentErrors(),
    });
  }

  requestActivities(request: ActivityRequestInput): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(`${this.base}/activity-requests`, request, {
      context: silentErrors(),
    });
  }

  /** Opens the discussion of a published report, or writes in the one that is there. The form shows why it failed. */
  writeAboutReport(reportId: string, message: string): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(
      `${this.base}/report-discussions`,
      { reportId, message },
      { context: silentErrors() },
    );
  }

  // The activity itself shows why one of these two failed.
  markDone(
    id: string,
    activityId: string,
    note: string,
    photos: readonly File[],
  ): Observable<RequestedActivity> {
    return this.http.post<RequestedActivity>(
      `${this.base}/${id}/activities/${activityId}/done`,
      photos.length ? toForm({ note }, photos) : { note },
      { context: silentErrors() },
    );
  }

  removeDoneMark(id: string, markId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/done-marks/${markId}/remove`, null, {
      context: silentErrors(),
    });
  }

  // A quiet read is one the person did not ask for, so its failure raises no toast.
  mine(query: PageQuery, quiet = false): Observable<Page<ConversationItem>> {
    return this.http.get<Page<ConversationItem>>(`${this.base}/mine`, {
      params: toParams(query),
      ...(quiet && { context: silentErrors() }),
    });
  }

  /** The conversations the person was added to as a care team member; empty for anyone else. */
  added(query: PageQuery, quiet = false): Observable<Page<ConversationItem>> {
    return this.http.get<Page<ConversationItem>>(`${this.base}/added`, {
      params: toParams(query),
      ...(quiet && { context: silentErrors() }),
    });
  }

  conversation(id: string, quiet = false): Observable<ConversationDetails> {
    return this.http.get<ConversationDetails>(
      `${this.base}/${id}`,
      quiet ? { context: silentErrors() } : {},
    );
  }

  /** The person is writing a reply. Said again every few seconds while they are. */
  typing(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/typing`, null, { context: silentErrors() });
  }

  /** The person was shown the conversation up to and including this message; null while it has none. */
  read(id: string, messageId: string | null): Observable<void> {
    return this.http.post<void>(
      `${this.base}/${id}/read`,
      { messageId },
      { context: silentErrors() },
    );
  }

  reply(id: string, text: string, files: readonly File[] = []): Observable<ConversationMessage> {
    return this.http.post<ConversationMessage>(
      `${this.base}/${id}/messages`,
      files.length ? toForm({ text }, files) : { text },
    );
  }

  /** The page itself shows why it failed. */
  close(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/close`, null, { context: silentErrors() });
  }

  /** The student's care team without those who are in the conversation already. The dialog says when it failed. */
  memberCandidates(id: string): Observable<ConversationPerson[]> {
    return this.http.get<ConversationPerson[]>(`${this.base}/${id}/members/candidates`, {
      context: silentErrors(),
    });
  }

  // The list of members and its dialog show why one of these three failed.
  addMember(
    id: string,
    userId: string,
    permission: MemberPermission,
  ): Observable<ConversationMember> {
    return this.http.post<ConversationMember>(
      `${this.base}/${id}/members`,
      { userId, permission },
      { context: silentErrors() },
    );
  }

  setMemberPermission(
    id: string,
    userId: string,
    permission: MemberPermission,
  ): Observable<ConversationMember> {
    return this.http.put<ConversationMember>(
      `${this.base}/${id}/members/${userId}`,
      { permission },
      { context: silentErrors() },
    );
  }

  removeMember(id: string, userId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/members/${userId}/remove`, null, {
      context: silentErrors(),
    });
  }

  // The dialog shows why one of these three failed.
  hideConversation(id: string, reason: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/hide`, { reason }, { context: silentErrors() });
  }

  /** The other students the conversation can be moved to. */
  moveCandidates(id: string): Observable<ConversationStudent[]> {
    return this.http.get<ConversationStudent[]>(`${this.base}/${id}/move/candidates`, {
      context: silentErrors(),
    });
  }

  moveConversation(id: string, studentId: string, reason: string): Observable<void> {
    return this.http.post<void>(
      `${this.base}/${id}/move`,
      { studentId, reason },
      { context: silentErrors() },
    );
  }

  // The message itself shows why one of these three failed, so they raise no toast.
  edit(id: string, messageId: string, text: string): Observable<ConversationMessage> {
    return this.http.put<ConversationMessage>(
      `${this.base}/${id}/messages/${messageId}`,
      { text },
      { context: silentErrors() },
    );
  }

  delete(id: string, messageId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/messages/${messageId}/delete`, null, {
      context: silentErrors(),
    });
  }

  hide(id: string, messageId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/messages/${messageId}/hide`, null, {
      context: silentErrors(),
    });
  }

  /** A message's file; the file itself says when it cannot be loaded. */
  attachment(id: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/attachments/${attachmentId}`, {
      responseType: 'blob',
      context: silentErrors(),
    });
  }

  /** Oldest first. The page answers every failure itself. */
  audit(id: string): Observable<ConversationAuditEntry[]> {
    return this.http.get<ConversationAuditEntry[]>(`${this.base}/${id}/audit`, {
      context: silentErrors(),
    });
  }

  branchInbox(branchId: string, query: PageQuery, quiet = false): Observable<Page<InboxItem>> {
    return this.http.get<Page<InboxItem>>(`${this.base}/branches/${branchId}/inbox`, {
      params: toParams(query),
      ...(quiet && { context: silentErrors() }),
    });
  }

  // The dialog of the response time shows why one of these two failed.
  responseTime(): Observable<ResponseTime> {
    return this.http.get<ResponseTime>(`${this.base}/response-time`, { context: silentErrors() });
  }

  setResponseTime(workingDays: number | null, version: number): Observable<ResponseTime> {
    return this.http.put<ResponseTime>(
      `${this.base}/response-time`,
      { workingDays },
      { headers: { 'If-Match': `"${version}"` }, context: silentErrors() },
    );
  }

  myChildren(quiet = false): Observable<MyChild[]> {
    return this.http.get<MyChild[]>(
      `${this.root}/students/my-children`,
      quiet ? { context: silentErrors() } : {},
    );
  }

  /** Read in the background for the menu, so a failure raises no toast. */
  mySpecialEducationScope(): Observable<MySpecialEducationScope> {
    return this.http.get<MySpecialEducationScope>(
      `${this.root}/identity/me/special-education-scope`,
      { context: silentErrors() },
    );
  }
}

/** The form the API takes in place of JSON when there are files. Empty texts are left out. */
function toForm(texts: Record<string, string>, files: readonly File[]): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(texts)) {
    if (value) form.append(name, value);
  }
  for (const file of files) form.append('files', file, file.name);
  return form;
}
