import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable } from 'rxjs';
import {
  ScheduleChange,
  ScheduleChoice,
  ScheduleEdit,
  ScheduleGroupChoice,
  ScheduleItem,
  ScheduleMonth,
  SchedulePlan,
  ScheduleToPlace,
  ScheduleWeek,
  ScheduleWeekPlanned,
} from './class-schedule-models';
import { Page } from './models';

/** A session of the week, as it was read last. */
type Placed = Pick<ScheduleItem, 'sessionId' | 'version'>;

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

  /** Makes the draft of an empty week: from the week before, or by suggested days when there is nothing to copy. */
  plan(branchId: string, week: string, by: 'copy' | 'fill'): Observable<ScheduleWeekPlanned> {
    return this.http.post<ScheduleWeekPlanned>(`${this.url(branchId)}/${by}`, null, {
      params: { week },
      context: silentErrors(),
    });
  }

  /** Each session of the week that has no day yet, those of one service one after the other. */
  toPlace(branchId: string, week: string): Observable<ScheduleToPlace[]> {
    return this.http.get<ScheduleToPlace[]>(`${this.url(branchId)}/to-place`, {
      params: { week },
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

  /** Who is in a group with a session, and who can come to it. */
  group(branchId: string, item: Placed): Observable<ScheduleGroupChoice> {
    return this.http.get<ScheduleGroupChoice>(this.groupOf(branchId, item), {
      context: silentErrors(),
    });
  }

  /** Puts a session into the group of another one, or makes a group of the two. It gets the Room of the other one. */
  joinGroup(branchId: string, item: Placed, withSessionId: string): Observable<ScheduleEdit> {
    return this.http.put<ScheduleEdit>(
      this.groupOf(branchId, item),
      { withSessionId },
      { headers: ifMatch(item.version), context: silentErrors() },
    );
  }

  /** It keeps its day and its Room. */
  leaveGroup(branchId: string, item: Placed): Observable<ScheduleEdit> {
    return this.http.delete<ScheduleEdit>(this.groupOf(branchId, item), {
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

  private placeOf(branchId: string, { sessionId }: Placed): string {
    return `${this.url(branchId)}/places/${sessionId}`;
  }

  private groupOf(branchId: string, item: Placed): string {
    return `${this.placeOf(branchId, item)}/group`;
  }
}
