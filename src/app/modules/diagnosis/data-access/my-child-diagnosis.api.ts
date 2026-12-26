import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import { ifMatch } from './diagnosis.api';
import { GuardianDiagnosis, GuardianDiagnosisPage } from './guardian-models';
import { QuestionAnswer, Questions } from './parent-item-models';

/** HTTP calls of a guardian for the diagnosis of their own child. The API answers 404 for any other student. */
@Injectable({ providedIn: 'root' })
export class MyChildDiagnosisApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis/my-children`;

  /** What is not hidden: the medical diagnoses, and the approved educational diagnoses. */
  page(studentId: string): Observable<GuardianDiagnosisPage> {
    return this.http.get<GuardianDiagnosisPage>(`${this.base}/${studentId}/diagnosis`);
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  file(studentId: string, fileId: string): Observable<Blob> {
    return this.http.get(`${this.base}/${studentId}/medical-files/${fileId}`, {
      responseType: 'blob',
    });
  }

  educationalDiagnosis(studentId: string, id: string): Observable<GuardianDiagnosis> {
    return this.http.get<GuardianDiagnosis>(
      `${this.base}/${studentId}/educational-diagnoses/${id}`,
    );
  }

  /** The questions of the school that can be answered now; an empty list when there are none. */
  questions(studentId: string): Observable<Questions[]> {
    return this.http.get<Questions[]>(`${this.base}/${studentId}/parent-items`);
  }

  answer(
    studentId: string,
    { educationalDiagnosisId, version }: Questions,
    answers: QuestionAnswer[],
  ): Observable<Questions> {
    return this.http.put<Questions>(
      `${this.base}/${studentId}/parent-items/${educationalDiagnosisId}`,
      { answers },
      { headers: ifMatch(version) },
    );
  }
}
