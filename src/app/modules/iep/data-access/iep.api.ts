import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import {
  AgeRangeChosen,
  HistoryItem,
  Iep,
  IepPresentLevel,
  IepSettingsValues,
  IepSummary,
  Page,
  SetUpOptions,
} from './models';

type Versioned = Pick<Iep, 'id' | 'version'>;

/** The notes of an IEP, by the end of their address. */
export type NoteKind = 'family-priorities' | 'student-views';

const ifMatch = ({ version }: Versioned) => ({ headers: { 'If-Match': `"${version}"` } });

/** HTTP calls of the IEPs. Every change answers with the whole IEP as the caller may see it. */
@Injectable({ providedIn: 'root' })
export class IepApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep`;

  /** Every IEP of the student, the newest first. */
  ofStudent(studentId: string): Observable<IepSummary[]> {
    return this.http.get<IepSummary[]>(`${this.base}/students/${studentId}/ieps`);
  }

  iep(id: string): Observable<Iep> {
    return this.http.get<Iep>(this.url(id));
  }

  /** The newest first. */
  history(id: string, page: number, pageSize: number): Observable<Page<HistoryItem>> {
    return this.http.get<Page<HistoryItem>>(`${this.url(id)}/history`, {
      params: { page, pageSize },
    });
  }

  /** Only for who may change the IEP. */
  setUpOptions(id: string): Observable<SetUpOptions> {
    return this.http.get<SetUpOptions>(`${this.url(id)}/set-up`);
  }

  /** The template stays: only `useTemplate` switches it. */
  chooseAgeRange(iep: Versioned, ageRangeId: string): Observable<AgeRangeChosen> {
    return this.http.put<AgeRangeChosen>(
      `${this.url(iep.id)}/age-range`,
      { ageRangeId },
      ifMatch(iep),
    );
  }

  useTemplate(iep: Versioned, templateId: string): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/template`, { templateId }, ifMatch(iep));
  }

  start(iep: Versioned): Observable<Iep> {
    return this.http.post<Iep>(`${this.url(iep.id)}/start`, null, ifMatch(iep));
  }

  changeSettings(iep: Versioned, settings: IepSettingsValues): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/settings`, { settings }, ifMatch(iep));
  }

  changePresentLevel(
    iep: Versioned,
    levelId: string,
    texts: Pick<IepPresentLevel, 'strengths' | 'needs'>,
  ): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/present-levels/${levelId}`, texts, ifMatch(iep));
  }

  /** Without a text the note is taken away. */
  changeNote(iep: Versioned, note: NoteKind, text: string | null): Observable<Iep> {
    return this.http.put<Iep>(`${this.url(iep.id)}/${note}`, { text }, ifMatch(iep));
  }

  private url(id: string): string {
    return `${this.base}/ieps/${id}`;
  }
}
