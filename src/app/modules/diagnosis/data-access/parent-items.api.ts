import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors } from '@core';
import { Observable, catchError, map, of } from 'rxjs';
import { ifMatch } from './diagnosis.api';
import { ParentAnswer, ParentItems } from './parent-item-models';

/** HTTP calls of staff for the parent items of an educational diagnosis. */
@Injectable({ providedIn: 'root' })
export class ParentItemsApi {
  private readonly http = inject(HttpClient);
  private readonly diagnosesUrl = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis/educational-diagnoses`;

  parentItems(diagnosisId: string): Observable<ParentItems> {
    return this.http.get<ParentItems>(this.url(diagnosisId));
  }

  /** The items the guardian is asked from now on. None turns the parent items off; the answers stay on file. */
  choose(diagnosisId: string, version: number, itemIds: string[]): Observable<ParentItems> {
    return this.http.put<ParentItems>(
      this.url(diagnosisId),
      { itemIds },
      { headers: ifMatch(version) },
    );
  }

  /**
   * The guardian's answers by the id of their item, to show beside those of staff. They are an extra there, so a failure
   * leaves them out and shows no toast.
   */
  answers(diagnosisId: string): Observable<ReadonlyMap<string, ParentAnswer>> {
    return this.http.get<ParentItems>(this.url(diagnosisId), { context: silentErrors() }).pipe(
      map(({ items }) => new Map(items.flatMap((i) => (i.answer ? [[i.itemId, i.answer]] : [])))),
      catchError(() => of(new Map<string, ParentAnswer>())),
    );
  }

  private url(diagnosisId: string): string {
    return `${this.diagnosesUrl}/${diagnosisId}/parent-items`;
  }
}
