import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable, map } from 'rxjs';
import { CareTeamCandidate, CareTeamPage, MyStudent, Page } from './models';

/** HTTP calls of the care team of a student. */
@Injectable({ providedIn: 'root' })
export class CareTeamApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis`;

  careTeam(studentId: string): Observable<CareTeamPage> {
    return this.http.get<CareTeamPage>(this.url(studentId));
  }

  /** The care team, asked in the background: a failure shows no toast. */
  careTeamSilently(studentId: string): Observable<CareTeamPage> {
    return this.http.get<CareTeamPage>(this.url(studentId), { context: silentErrors() });
  }

  /** Whether the student has required specializations. It only sorts a list of staff: a failure shows no toast. */
  hasRequiredSpecializations(studentId: string): Observable<boolean> {
    return this.careTeamSilently(studentId).pipe(
      map((team) => team.requiredSpecializations.length > 0),
    );
  }

  /** The staff of the student's branch who can join the care team, matching first. At most `CANDIDATES_MAX`. */
  candidates(studentId: string, search: string): Observable<CareTeamCandidate[]> {
    return this.http.get<CareTeamCandidate[]>(`${this.url(studentId)}/candidates`, {
      params: toParams({ search }),
    });
  }

  add(studentId: string, userId: string): Observable<CareTeamPage> {
    return this.http.post<CareTeamPage>(this.url(studentId), { userId });
  }

  remove(studentId: string, userId: string): Observable<CareTeamPage> {
    return this.http.post<CareTeamPage>(`${this.url(studentId)}/${userId}/remove`, null);
  }

  /** The students whose care team the caller is on; an empty page for anyone else. */
  myStudents(query: { page: number; pageSize: number }): Observable<Page<MyStudent>> {
    return this.http.get<Page<MyStudent>>(`${this.base}/care-team/my-students`, {
      params: toParams(query),
    });
  }

  private url(studentId: string): string {
    return `${this.base}/students/${studentId}/care-team`;
  }
}
