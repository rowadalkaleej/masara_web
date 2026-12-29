import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { Observable } from 'rxjs';
import { IepStudent, Page } from './models';
import {
  BranchOverview,
  OverviewKind,
  OverviewSearchResult,
  OverviewStudent,
} from './overview-models';

/** HTTP calls of the branch overview. The screens say themselves why one failed. */
@Injectable({ providedIn: 'root' })
export class OverviewApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/iep/overview`;

  /** With a `kind`, only the rows that have a reason of it. */
  ofBranch(branchId: string, kind: OverviewKind | null): Observable<BranchOverview> {
    return this.http.get<BranchOverview>(this.base, {
      params: toParams({ branchId, kind }),
      context: silentErrors(),
    });
  }

  /** Those for whom nothing waits, by name. */
  nothingWaits(branchId: string, page: number, pageSize: number): Observable<Page<IepStudent>> {
    return this.http.get<Page<IepStudent>>(`${this.base}/nothing-waits`, {
      params: toParams({ branchId, page, pageSize }),
      context: silentErrors(),
    });
  }

  /** In every branch of the caller. */
  search(search: string): Observable<OverviewSearchResult> {
    return this.http.get<OverviewSearchResult>(`${this.base}/search`, {
      params: toParams({ search }),
      context: silentErrors(),
    });
  }

  student(id: string): Observable<OverviewStudent> {
    return this.http.get<OverviewStudent>(`${this.base}/students/${id}`, {
      context: silentErrors(),
    });
  }
}
