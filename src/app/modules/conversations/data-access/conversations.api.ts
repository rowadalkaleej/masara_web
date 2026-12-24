import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { toParams } from '@shared';
import { Observable } from 'rxjs';
import {
  ConversationDetails,
  ConversationItem,
  ConversationMessage,
  MyChild,
  MySpecialEducationScope,
  Page,
  QuestionInput,
} from './models';

/** Typed access to `/api/v1/conversations`, and the Students and Identity reads its screens need. */
@Injectable({ providedIn: 'root' })
export class ConversationsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/conversations`;

  ask(question: QuestionInput): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(`${this.base}/questions`, question);
  }

  mine(query: { page: number; pageSize: number }): Observable<Page<ConversationItem>> {
    return this.http.get<Page<ConversationItem>>(`${this.base}/mine`, { params: toParams(query) });
  }

  conversation(id: string): Observable<ConversationDetails> {
    return this.http.get<ConversationDetails>(`${this.base}/${id}`);
  }

  reply(id: string, text: string): Observable<ConversationMessage> {
    return this.http.post<ConversationMessage>(`${this.base}/${id}/messages`, { text });
  }

  branchInbox(
    branchId: string,
    query: { page: number; pageSize: number },
  ): Observable<Page<ConversationItem>> {
    return this.http.get<Page<ConversationItem>>(`${this.base}/branches/${branchId}/inbox`, {
      params: toParams(query),
    });
  }

  myChildren(): Observable<MyChild[]> {
    return this.http.get<MyChild[]>(`${this.root}/students/my-children`);
  }

  /** Read in the background for the menu, so a failure raises no toast. */
  mySpecialEducationScope(): Observable<MySpecialEducationScope> {
    return this.http.get<MySpecialEducationScope>(
      `${this.root}/identity/me/special-education-scope`,
      { context: silentErrors() },
    );
  }
}
