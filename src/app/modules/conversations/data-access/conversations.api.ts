import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { PageQuery, toParams } from '@shared';
import { Observable } from 'rxjs';
import {
  ConversationAuditEntry,
  ConversationDetails,
  ConversationItem,
  ConversationMessage,
  InboxItem,
  MyChild,
  MySpecialEducationScope,
  OverdueConversation,
  Page,
  QuestionInput,
  ResponseTime,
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

  // A quiet read is one the person did not ask for, so its failure raises no toast.
  mine(query: PageQuery, quiet = false): Observable<Page<ConversationItem>> {
    return this.http.get<Page<ConversationItem>>(`${this.base}/mine`, {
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

  /** The person was shown the conversation up to and including this message. */
  read(id: string, messageId: string): Observable<void> {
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

  /** Not paged; the one that waits longest first. */
  overdue(branchId: string): Observable<OverdueConversation[]> {
    return this.http.get<OverdueConversation[]>(`${this.base}/branches/${branchId}/overdue`);
  }

  // The dialog of the response time shows why one of these two failed.
  responseTime(): Observable<ResponseTime> {
    return this.http.get<ResponseTime>(`${this.base}/response-time`, { context: silentErrors() });
  }

  setResponseTime(workingDays: number | null): Observable<ResponseTime> {
    return this.http.put<ResponseTime>(
      `${this.base}/response-time`,
      { workingDays },
      { context: silentErrors() },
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
