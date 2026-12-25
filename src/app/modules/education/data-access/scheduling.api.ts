import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, toParams } from '@core';
import { Observable } from 'rxjs';
import { ifMatch } from './education.api';
import {
  AbsenceItem,
  AbsencePerson,
  CalendarSettings,
  DayOffItem,
  Page,
  RoomItem,
  TimeOffInput,
  WeekDay,
} from './models';

/**
 * What a branch's schedule needs before a week is built: its calendar (Education), its Rooms and absences (the API's
 * Iep module), and the one action that adds a Day off or an absence.
 */
@Injectable({ providedIn: 'root' })
export class SchedulingApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;

  calendarSettings(branchId: string): Observable<CalendarSettings> {
    return this.http.get<CalendarSettings>(this.settings(branchId));
  }

  setSchoolDays(branchId: string, days: WeekDay[], version: number): Observable<CalendarSettings> {
    return this.http.put<CalendarSettings>(
      `${this.settings(branchId)}/school-days`,
      { days },
      { headers: ifMatch(version) },
    );
  }

  setSchoolDayLength(
    branchId: string,
    minutes: number,
    version: number,
  ): Observable<CalendarSettings> {
    return this.http.put<CalendarSettings>(
      `${this.settings(branchId)}/school-day-length`,
      { minutes },
      { headers: ifMatch(version) },
    );
  }

  daysOff(branchId: string): Observable<DayOffItem[]> {
    return this.http.get<DayOffItem[]>(`${this.education(branchId)}/days-off`);
  }

  removeDayOff(branchId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.education(branchId)}/days-off/${id}`);
  }

  /** Every Room of the branch, active or not. */
  rooms(branchId: string): Observable<RoomItem[]> {
    return this.http.get<RoomItem[]>(`${this.iep(branchId)}/rooms`);
  }

  room(branchId: string, id: string): Observable<RoomItem> {
    return this.http.get<RoomItem>(`${this.iep(branchId)}/rooms/${id}`);
  }

  addRoom(branchId: string, name: string): Observable<RoomItem> {
    return this.http.post<RoomItem>(`${this.iep(branchId)}/rooms`, { name });
  }

  renameRoom(branchId: string, id: string, name: string, version: number): Observable<RoomItem> {
    return this.http.put<RoomItem>(
      `${this.iep(branchId)}/rooms/${id}`,
      { name },
      { headers: ifMatch(version) },
    );
  }

  deactivateRoom(branchId: string, id: string): Observable<void> {
    return this.http.post<void>(`${this.iep(branchId)}/rooms/${id}/deactivate`, null);
  }

  activateRoom(branchId: string, id: string): Observable<void> {
    return this.http.post<void>(`${this.iep(branchId)}/rooms/${id}/activate`, null);
  }

  absences(branchId: string): Observable<AbsenceItem[]> {
    return this.http.get<AbsenceItem[]>(`${this.iep(branchId)}/absences`);
  }

  /** Who can be marked absent in the branch, by name. */
  absencePeople(branchId: string, search: string): Observable<Page<AbsencePerson>> {
    return this.http.get<Page<AbsencePerson>>(`${this.iep(branchId)}/absences/teachers`, {
      params: toParams({ search, page: 1, pageSize: 20 }),
    });
  }

  removeAbsence(branchId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.iep(branchId)}/absences/${id}`);
  }

  addTimeOff(branchId: string, input: TimeOffInput): Observable<unknown> {
    return this.http.post(`${this.root}/branches/${branchId}/time-off`, input);
  }

  private education(branchId: string): string {
    return `${this.root}/education/branches/${branchId}`;
  }

  private settings(branchId: string): string {
    return `${this.education(branchId)}/calendar-settings`;
  }

  private iep(branchId: string): string {
    return `${this.root}/iep/branches/${branchId}`;
  }
}
