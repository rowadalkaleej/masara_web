import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable } from 'rxjs';
import { ReschedulingChoice, ReschedulingItem } from './rescheduling-models';

/**
 * The sessions of a branch that need rescheduling. It only reads: what a Supervisor decides is a change of the session as any other
 * (`IepApi`). No call raises a message when it fails.
 */
@Injectable({ providedIn: 'root' })
export class ReschedulingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/branches`;

  /** By priority, and in each by day. */
  list(branchId: string): Observable<ReschedulingItem[]> {
    return this.http.get<ReschedulingItem[]>(this.url(branchId), { context: silentErrors() });
  }

  /**
   * @param week Any day of the week to choose from; null for the week in which the session stands.
   * @param holderId Who would hold it on another day; null for who does it by itself.
   */
  choice(
    branchId: string,
    sessionId: string,
    week: string | null,
    holderId: string | null,
  ): Observable<ReschedulingChoice> {
    return this.http.get<ReschedulingChoice>(`${this.url(branchId)}/${sessionId}`, {
      params: { ...(week && { week }), ...(holderId && { holderId }) },
      context: silentErrors(),
    });
  }

  private url(branchId: string): string {
    return `${this.base}/${branchId}/class-schedule/to-reschedule`;
  }
}
