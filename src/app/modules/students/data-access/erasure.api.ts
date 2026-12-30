import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, inBranch, silentErrors, toParams } from '@core';
import { Observable } from 'rxjs';
import {
  EndedPeriods,
  ErasedStudent,
  ErasureApproved,
  ErasureHoldItem,
  ErasurePart,
  ErasurePreview,
  ErasureRefusal,
  ErasureRequestInput,
  ErasureRequestItem,
  HoldReason,
} from './erasure.models';
import { Page, StudentInBranch } from './models';

/** Requests for erasure, holds, and the students whose period has ended. */
@Injectable({ providedIn: 'root' })
export class ErasureApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/students`;

  /** Those of all students, or of one. */
  requests(
    query: { open?: boolean | null; page: number; pageSize: number },
    student?: StudentInBranch,
  ): Observable<Page<ErasureRequestItem>> {
    return this.http.get<Page<ErasureRequestItem>>(`${this.base}/erasure-requests`, {
      params: toParams({ ...query, studentId: student?.id }),
      context: inBranch(student?.branchId),
    });
  }

  record(
    { id, branchId }: StudentInBranch,
    input: ErasureRequestInput,
  ): Observable<ErasureRequestItem> {
    return this.http.post<ErasureRequestItem>(`${this.base}/${id}/erasure-requests`, input, {
      context: inBranch(branchId),
    });
  }

  preview(requestId: string): Observable<ErasurePreview> {
    return this.http.get<ErasurePreview>(`${this.base}/erasure-requests/${requestId}/preview`);
  }

  /**
   * Erases `parts`, which the preview said go; the API refuses when it is something else by now. A missing answer is for
   * the caller to explain: the data can be gone all the same.
   */
  approve(
    requestId: string,
    body: { parts: ErasurePart[]; tell: boolean; note: string | null },
  ): Observable<ErasureApproved> {
    return this.http.post<ErasureApproved>(
      `${this.base}/erasure-requests/${requestId}/approve`,
      body,
      { context: silentErrors() },
    );
  }

  refuse(
    requestId: string,
    body: { reason: ErasureRefusal; tell: boolean; note: string | null },
  ): Observable<ErasureRequestItem> {
    return this.http.post<ErasureRequestItem>(
      `${this.base}/erasure-requests/${requestId}/refuse`,
      body,
    );
  }

  extend(
    requestId: string,
    body: { days: number; reason: string; tell: boolean },
  ): Observable<ErasureRequestItem> {
    return this.http.post<ErasureRequestItem>(
      `${this.base}/erasure-requests/${requestId}/extend`,
      body,
    );
  }

  /** The holds that stand, of all students or of one. */
  holds(student?: StudentInBranch): Observable<ErasureHoldItem[]> {
    return this.http.get<ErasureHoldItem[]>(`${this.base}/erasure-holds`, {
      params: toParams({ studentId: student?.id }),
      context: inBranch(student?.branchId),
    });
  }

  placeHold(
    { id, branchId }: StudentInBranch,
    body: { reason: HoldReason; note: string | null },
  ): Observable<ErasureHoldItem> {
    return this.http.post<ErasureHoldItem>(`${this.base}/${id}/erasure-hold`, body, {
      context: inBranch(branchId),
    });
  }

  liftHold({ id, branchId }: StudentInBranch): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/erasure-hold/lift`, null, {
      context: inBranch(branchId),
    });
  }

  endedPeriods(): Observable<EndedPeriods> {
    return this.http.get<EndedPeriods>(`${this.base}/ended-periods`);
  }

  /** Erases one student of that list. `parts` is what the list said goes; the API refuses when it is something else by now. */
  erase(studentId: string, parts: ErasurePart[]): Observable<ErasedStudent> {
    return this.http.post<ErasedStudent>(
      `${this.base}/${studentId}/erase`,
      { parts },
      { context: silentErrors() },
    );
  }
}
