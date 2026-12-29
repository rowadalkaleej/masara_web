import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable } from 'rxjs';
import { GuardianIepPage, GuardianSession, GuardianWeek } from './guardian-models';
import { Page } from './models';

/** What a guardian reads of the IEPs of their child. The API answers 404 to anyone who is not the child's guardian. */
@Injectable({ providedIn: 'root' })
export class MyChildIepApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/my-children`;

  /** Without a term it is the current one. */
  page(studentId: string, termId: string | null): Observable<GuardianIepPage> {
    return this.http.get<GuardianIepPage>(`${this.base}/${studentId}/ieps`, {
      params: termId ? { termId } : {},
    });
  }

  /** The sessions of one of these IEPs in the same term, the newest first. It is empty also while a Supervisor does not show them. */
  sessions(
    of: { studentId: string; iepId: string; termId: string | null },
    page: number,
    pageSize: number,
  ): Observable<Page<GuardianSession>> {
    const url = `${this.base}/${of.studentId}/ieps/${of.iepId}/sessions`;
    return this.http.get<Page<GuardianSession>>(url, {
      params: { ...(of.termId && { termId: of.termId }), page, pageSize },
      context: silentErrors(),
    });
  }

  /** A file of a session that a Supervisor shows. The API logs each opening, so ask only when the guardian does. */
  sessionFile(studentId: string, iepId: string, fileId: string): Observable<Blob> {
    const url = `${this.base}/${studentId}/ieps/${iepId}/session-files/${fileId}`;
    return this.http.get(url, { responseType: 'blob' });
  }

  /** The approved week of a child. @param day Any day of it; null for the week of today. */
  week(studentId: string, day: string | null): Observable<GuardianWeek> {
    return this.http.get<GuardianWeek>(`${this.base}/${studentId}/week`, {
      params: day ? { week: day } : {},
      context: silentErrors(),
    });
  }
}
