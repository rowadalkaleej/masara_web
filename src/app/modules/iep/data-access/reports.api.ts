import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable } from 'rxjs';
import type {
  GuardianReport,
  GuardianReportSummary,
  ProgressReport,
  ProgressReportSummary,
} from './report-models';

type Versioned = Pick<ProgressReport, 'id' | 'version'>;

/**
 * HTTP calls of the progress reports, for the staff and for the guardians. Every change answers with the whole report. The pages say
 * themselves why one failed.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep`;

  /** Those of an IEP that the caller reads, the newest first. */
  ofIep(iepId: string): Observable<ProgressReportSummary[]> {
    return this.http.get<ProgressReportSummary[]>(`${this.base}/ieps/${iepId}/reports`, {
      context: silentErrors(),
    });
  }

  /** With a `reportRequestId` it answers that report request of a guardian once it is published. */
  create(
    iepId: string,
    values: { firstDay: string; lastDay: string; reportRequestId?: string },
  ): Observable<ProgressReport> {
    return this.http.post<ProgressReport>(`${this.base}/ieps/${iepId}/reports`, values, {
      context: silentErrors(),
    });
  }

  report(id: string): Observable<ProgressReport> {
    return this.http.get<ProgressReport>(`${this.base}/reports/${id}`, {
      context: silentErrors(),
    });
  }

  /** The message to the guardians. */
  writeMessage(report: Versioned, text: string): Observable<ProgressReport> {
    return this.change('put', report, 'comment', { text });
  }

  /** A comment for the guardians, or an internal note. Empty for none. */
  writeOn(
    report: Versioned,
    objectiveId: string,
    kind: 'comment' | 'note',
    text: string,
  ): Observable<ProgressReport> {
    return this.change('put', report, `objectives/${objectiveId}/${kind}`, { text });
  }

  /** @param fingerprint Of what the Supervisor read. */
  publish(report: Versioned, fingerprint: string | null): Observable<ProgressReport> {
    return this.change('post', report, 'publish', { fingerprint });
  }

  discard(report: Versioned, reason: string): Observable<ProgressReport> {
    return this.change('post', report, 'discard', { reason });
  }

  /** Makes the Draft that is to take the place of a published report. */
  newVersion(id: string): Observable<ProgressReport> {
    return this.http.post<ProgressReport>(`${this.base}/reports/${id}/new-version`, null, {
      context: silentErrors(),
    });
  }

  withdraw(report: Versioned, reason: string): Observable<ProgressReport> {
    return this.change('post', report, 'withdraw', { reason });
  }

  /** The published ones of a child, for a guardian, the newest first. */
  ofChild(studentId: string): Observable<GuardianReportSummary[]> {
    return this.http.get<GuardianReportSummary[]>(`${this.base}/my-children/${studentId}/reports`, {
      context: silentErrors(),
    });
  }

  /** A guardian opens a report. The API keeps the first time. */
  open(studentId: string, reportId: string): Observable<GuardianReport> {
    const url = `${this.base}/my-children/${studentId}/reports/${reportId}`;
    return this.http.get<GuardianReport>(url, { context: silentErrors() });
  }

  private change(
    method: 'put' | 'post',
    { id, version }: Versioned,
    path: string,
    body: object,
  ): Observable<ProgressReport> {
    return this.http.request<ProgressReport>(method, `${this.base}/reports/${id}/${path}`, {
      body,
      headers: { 'If-Match': `"${version}"` },
      context: silentErrors(),
    });
  }
}
