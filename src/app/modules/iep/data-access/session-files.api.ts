import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import type { FileOpening } from '@shared';
import { Observable } from 'rxjs';
import type { SessionFileKind } from './session-file-models';
import type { IepSessionRecord } from './session-models';

/**
 * The files of a session. Each change answers with the session. None sends its version, because none moves it. The page says it when one
 * fails.
 */
@Injectable({ providedIn: 'root' })
export class SessionFilesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/sessions`;

  /** Says how far it is on the way. */
  add(
    sessionId: string,
    kind: SessionFileKind,
    file: File,
  ): Observable<HttpEvent<IepSessionRecord>> {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file, file.name);
    return this.http.post<IepSessionRecord>(`${this.base}/${sessionId}/files`, form, {
      observe: 'events',
      reportUploadProgress: true,
      context: silentErrors(),
    });
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  file(sessionId: string, fileId: string): Observable<Blob> {
    return this.http.get(`${this.base}/${sessionId}/files/${fileId}`, { responseType: 'blob' });
  }

  /** Who opened the file and when, the newest first. For Supervisors only. */
  openings(sessionId: string, fileId: string): Observable<FileOpening[]> {
    return this.http.get<FileOpening[]>(`${this.base}/${sessionId}/files/${fileId}/openings`);
  }

  /** From a signed session it needs a reason, and waits for a Supervisor unless one sends it. */
  remove(sessionId: string, fileId: string, reason: string | null): Observable<IepSessionRecord> {
    return this.post(`${sessionId}/files/${fileId}/remove`, { reason });
  }

  accept(sessionId: string, removalId: string): Observable<IepSessionRecord> {
    return this.post(`${sessionId}/file-removals/${removalId}/accept`, null);
  }

  reject(sessionId: string, removalId: string, reason: string): Observable<IepSessionRecord> {
    return this.post(`${sessionId}/file-removals/${removalId}/reject`, { reason });
  }

  /** To the guardian, or away from them again. */
  show(sessionId: string, fileId: string, isShown: boolean): Observable<IepSessionRecord> {
    const url = `${this.base}/${sessionId}/files/${fileId}/guardian-view`;
    return this.http.put<IepSessionRecord>(url, { isShown }, { context: silentErrors() });
  }

  require(sessionId: string, fileKind: SessionFileKind): Observable<IepSessionRecord> {
    return this.post(`${sessionId}/required-files`, { fileKind });
  }

  stopRequiring(sessionId: string, requiredFileId: string): Observable<IepSessionRecord> {
    const url = `${this.base}/${sessionId}/required-files/${requiredFileId}`;
    return this.http.delete<IepSessionRecord>(url, { context: silentErrors() });
  }

  private post(path: string, body: object | null): Observable<IepSessionRecord> {
    return this.http.post<IepSessionRecord>(`${this.base}/${path}`, body, {
      context: silentErrors(),
    });
  }
}
