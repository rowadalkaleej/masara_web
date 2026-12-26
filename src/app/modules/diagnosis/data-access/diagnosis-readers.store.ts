import { Injectable, inject } from '@angular/core';
import { Observable, catchError, finalize, map, of, share } from 'rxjs';
import { CareTeamApi } from './care-team.api';

/** Whose diagnosis the caller reads, for those whose role does not say it. */
@Injectable({ providedIn: 'root' })
export class DiagnosisReadersStore {
  private readonly api = inject(CareTeamApi);
  /** The answers still waited for, by student. */
  private readonly asked = new Map<string, Observable<boolean>>();

  /**
   * Whether the caller reads this student's diagnosis. Everyone who does may read the care team. The link and the mark on
   * the student file ask at the same time and share one request. No answer is kept: a care team changes.
   */
  readsDiagnosisOf(studentId: string): Observable<boolean> {
    const asked = this.asked.get(studentId);
    if (asked) return asked;
    const answer = this.api.careTeamSilently(studentId).pipe(
      map(() => true),
      catchError(() => of(false)),
      finalize(() => this.asked.delete(studentId)),
      share(),
    );
    this.asked.set(studentId, answer);
    return answer;
  }
}
