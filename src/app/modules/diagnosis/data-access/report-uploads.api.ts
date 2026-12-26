import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import { ifMatch } from './diagnosis.api';
import { GuardianUpload, MedicalDiagnosisItem, UploadAcceptance, WaitingUpload } from './models';

/** HTTP calls of the medical reports guardians send. */
@Injectable({ providedIn: 'root' })
export class ReportUploadsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis`;

  /** What the caller, a guardian, sent for their child, the newest first. */
  mine(studentId: string): Observable<GuardianUpload[]> {
    return this.http.get<GuardianUpload[]>(this.mineUrl(studentId));
  }

  send(studentId: string, file: File): Observable<GuardianUpload> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<GuardianUpload>(this.mineUrl(studentId), form);
  }

  /** The uploads of the student's guardians that wait, the oldest first. For Supervisors only. */
  waiting(studentId: string): Observable<WaitingUpload[]> {
    return this.http.get<WaitingUpload[]>(`${this.base}/students/${studentId}/report-uploads`);
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  waitingFile(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/report-uploads/${id}/file`, { responseType: 'blob' });
  }

  /** Answers with the medical diagnosis the file is on now. */
  accept(u: WaitingUpload, acceptance: UploadAcceptance): Observable<MedicalDiagnosisItem> {
    return this.http.post<MedicalDiagnosisItem>(
      `${this.base}/report-uploads/${u.id}/accept`,
      acceptance,
      { headers: ifMatch(u.version) },
    );
  }

  private mineUrl(studentId: string): string {
    return `${this.base}/my-children/${studentId}/report-uploads`;
  }
}
