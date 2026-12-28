import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { ConversationDetails, ReportLine, SentText } from './models';

/** An IEP of a student, as far as a report of it is concerned (`GET iep/students/{id}/ieps`). */
export interface StudentIep {
  id: string;
  status: 'Draft' | 'Active' | 'Completed' | 'Cancelled';
  /** Null on one that was never activated, which has no reports. */
  startDate: string | null;
}

/** A progress report in the list of its IEP (`GET iep/ieps/{id}/reports`). */
export interface PublishedReport {
  id: string;
  kind: 'OnDemand' | 'Term' | 'Final';
  /** Only of a Term report. */
  term: { name: SentText } | null;
  status: string;
  firstDay: string;
  lastDay: string;
}

/** The calls that only a report request needs, with the reads of the Iep module for its answer. The screens show themselves why one failed. */
@Injectable({ providedIn: 'root' })
export class ReportRequestsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/conversations`;

  /** @param note Empty for none. */
  ask(studentId: string, note: string): Observable<ConversationDetails> {
    return this.http.post<ConversationDetails>(
      `${this.base}/report-requests`,
      note ? { studentId, note } : { studentId },
      { context: silentErrors() },
    );
  }

  /** The newest first. */
  ieps(studentId: string): Observable<StudentIep[]> {
    return this.http.get<StudentIep[]>(`${this.root}/iep/students/${studentId}/ieps`, {
      context: silentErrors(),
    });
  }

  /** The published reports of all IEPs of the student, each in its newest version. The API lists the reports of one IEP at a time. */
  publishedReports(studentId: string): Observable<PublishedReport[]> {
    return this.ieps(studentId).pipe(
      map((ieps) => ieps.filter((iep) => iep.startDate)),
      switchMap((ieps) =>
        ieps.length ? forkJoin(ieps.map((iep) => this.reports(iep.id))) : of([]),
      ),
      map((lists) => lists.flat().filter((report) => report.status === 'Published')),
    );
  }

  /** Answers the request with a published report. */
  link(id: string, reportId: string): Observable<ReportLine> {
    return this.http.post<ReportLine>(
      `${this.base}/${id}/reports`,
      { reportId },
      { context: silentErrors() },
    );
  }

  /** Takes the report out of the request again. The report itself does not change. */
  remove(id: string, reportId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/reports/${reportId}/remove`, null, {
      context: silentErrors(),
    });
  }

  private reports(iepId: string): Observable<PublishedReport[]> {
    return this.http.get<PublishedReport[]>(`${this.root}/iep/ieps/${iepId}/reports`, {
      context: silentErrors(),
    });
  }
}
