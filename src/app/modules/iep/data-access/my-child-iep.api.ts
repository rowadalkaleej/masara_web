import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import { GuardianIepPage } from './guardian-models';

/** What a guardian reads of the IEPs of their child. The API answers 404 to anyone who is not the child's guardian. */
@Injectable({ providedIn: 'root' })
export class MyChildIepApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/my-children`;

  /** Without a term it is the current one. */
  page(studentId: string, termId: string | null): Observable<GuardianIepPage> {
    return this.http.get<GuardianIepPage>(`${this.base}/${studentId}/ieps`, {
      params: termId ? { termId } : {},
    });
  }
}
