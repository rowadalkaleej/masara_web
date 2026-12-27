import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable } from 'rxjs';
import {
  ScheduleChange,
  ScheduleChoice,
  ScheduleEdit,
  ScheduleItem,
  ScheduleMonth,
  SchedulePlan,
  ScheduleWeek,
} from './class-schedule-models';
import { Page } from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

/**
 * HTTP calls of the Class Schedule of a branch. A week is named by any day of it, and is that of today without one. No call raises a
 * message when it fails: the page says it where it belongs.
 */
@Injectable({ providedIn: 'root' })
export class ClassScheduleApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/branches`;

  week(branchId: string, day: string | null): Observable<ScheduleWeek> {
    return this.http.get<ScheduleWeek>(this.url(branchId), {
      params: day ? { week: day } : {},
      context: silentErrors(),
    });
  }

  /** For a session that stands in the week, or for the next session of each service of a student. */
  days(
    branchId: string,
    week: string,
    of: { sessionId: string } | { studentId: string },
  ): Observable<ScheduleChoice[]> {
    return this.http.get<ScheduleChoice[]>(`${this.url(branchId)}/days`, {
      params: { week, ...of },
      context: silentErrors(),
    });
  }

  /** Puts the next session of a service on a day. `sessionServiceId` is that of the service on the IEP. */
  place(branchId: string, sessionServiceId: string, day: string): Observable<ScheduleEdit> {
    return this.http.post<ScheduleEdit>(
      `${this.url(branchId)}/places`,
      { sessionServiceId, day },
      { context: silentErrors() },
    );
  }

  change(branchId: string, item: ScheduleItem, plan: SchedulePlan): Observable<ScheduleEdit> {
    return this.http.put<ScheduleEdit>(this.placeOf(branchId, item), plan, {
      headers: ifMatch(item.version),
      context: silentErrors(),
    });
  }

  /** Takes it out of the week. */
  remove(branchId: string, item: ScheduleItem): Observable<ScheduleEdit> {
    return this.http.delete<ScheduleEdit>(this.placeOf(branchId, item), {
      headers: ifMatch(item.version),
      context: silentErrors(),
    });
  }

  /** @param sessionIds Every session of the teacher's day, in the new order. */
  order(
    branchId: string,
    teacherId: string,
    day: string,
    sessionIds: readonly string[],
  ): Observable<ScheduleEdit> {
    return this.http.put<ScheduleEdit>(
      `${this.url(branchId)}/order`,
      { teacherId, day, sessionIds },
      { context: silentErrors() },
    );
  }

  /** @param version Null only while the week has none. */
  approve(branchId: string, week: string, version: number | null): Observable<ScheduleWeek> {
    return this.http.post<ScheduleWeek>(`${this.url(branchId)}/approve`, null, {
      params: { week },
      ...(version === null ? {} : { headers: ifMatch(version) }),
      context: silentErrors(),
    });
  }

  /** @param month Like `2030-01`. */
  month(branchId: string, month: string): Observable<ScheduleMonth> {
    return this.http.get<ScheduleMonth>(`${this.url(branchId)}/months/${month}`, {
      context: silentErrors(),
    });
  }

  /** The log of an approved week, the newest first. */
  changes(
    branchId: string,
    week: string,
    page: number,
    pageSize: number,
  ): Observable<Page<ScheduleChange>> {
    return this.http.get<Page<ScheduleChange>>(`${this.url(branchId)}/changes`, {
      params: { week, page, pageSize },
      context: silentErrors(),
    });
  }

  private url(branchId: string): string {
    return `${this.base}/${branchId}/class-schedule`;
  }

  private placeOf(branchId: string, { sessionId }: ScheduleItem): string {
    return `${this.url(branchId)}/places/${sessionId}`;
  }
}
