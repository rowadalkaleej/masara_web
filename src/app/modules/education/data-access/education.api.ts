import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { AuditPage, toParams } from '@shared';
import { Observable } from 'rxjs';
import {
  AcademicYearDetails,
  AcademicYearInput,
  AcademicYearItem,
  BranchCalendar,
  FacilityDetails,
  FacilityInput,
  FacilityItem,
  FacilityStatusInput,
  GradeSubjectItem,
  GradeSubjectTermItem,
  GroupDetails,
  GroupInput,
  GroupItem,
  GroupStatus,
  OfferingInput,
  OfferingKind,
  OfferingsMatrix,
  Page,
  Requirement,
  TermInput,
  TermItem,
} from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

/** Typed access to `/api/v1/education` beyond the definition types. */
@Injectable({ providedIn: 'root' })
export class EducationApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/education`;

  // Calendar (BR-EDU-001…003)
  years(includeArchived = false): Observable<AcademicYearItem[]> {
    return this.http.get<AcademicYearItem[]>(`${this.base}/academic-years`, {
      params: toParams({ includeArchived }),
    });
  }

  year(id: string): Observable<AcademicYearDetails> {
    return this.http.get<AcademicYearDetails>(`${this.base}/academic-years/${id}`);
  }

  createYear(input: AcademicYearInput): Observable<AcademicYearDetails> {
    return this.http.post<AcademicYearDetails>(`${this.base}/academic-years`, input);
  }

  updateYear(
    id: string,
    input: AcademicYearInput,
    version: number,
  ): Observable<AcademicYearDetails> {
    return this.http.put<AcademicYearDetails>(`${this.base}/academic-years/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  yearAction(
    id: string,
    action: 'activate' | 'complete' | 'archive',
  ): Observable<AcademicYearDetails> {
    return this.http.post<AcademicYearDetails>(`${this.base}/academic-years/${id}/${action}`, null);
  }

  createTerm(yearId: string, input: TermInput, branchId?: string | null): Observable<TermItem> {
    return this.http.post<TermItem>(
      branchId
        ? `${this.base}/branches/${branchId}/academic-years/${yearId}/terms`
        : `${this.base}/academic-years/${yearId}/terms`,
      input,
    );
  }

  updateTerm(term: TermItem, input: TermInput): Observable<TermItem> {
    return this.http.put<TermItem>(
      term.branchId
        ? `${this.base}/branches/${term.branchId}/terms/${term.id}`
        : `${this.base}/terms/${term.id}`,
      input,
      { headers: ifMatch(term.version) },
    );
  }

  deleteTerm(term: TermItem): Observable<void> {
    return this.http.delete<void>(
      term.branchId
        ? `${this.base}/branches/${term.branchId}/terms/${term.id}`
        : `${this.base}/terms/${term.id}`,
    );
  }

  branchCalendar(branchId: string): Observable<BranchCalendar> {
    return this.http.get<BranchCalendar>(`${this.base}/branches/${branchId}/calendar`);
  }

  branchYear(
    branchId: string,
    yearId: string,
    action: 'start' | 'close' | 'reopen',
    closeCurrent = false,
  ): Observable<BranchCalendar> {
    return this.http.post<BranchCalendar>(
      `${this.base}/branches/${branchId}/academic-years/${yearId}/${action}`,
      null,
      { params: toParams(action === 'start' && closeCurrent ? { closeCurrent: true } : {}) },
    );
  }

  // Structure (BR-EDU-006, 008)
  gradeSubjects(
    programId: string | null,
    termId: string | null = null,
  ): Observable<GradeSubjectItem[]> {
    return this.http.get<GradeSubjectItem[]>(`${this.base}/grade-subjects`, {
      params: toParams({ programId, termId }),
    });
  }

  /** Company terms a grade-subject change can start from (plans/grade-subject-terms). */
  gradeSubjectTerms(): Observable<GradeSubjectTermItem[]> {
    return this.http.get<GradeSubjectTermItem[]>(`${this.base}/grade-subjects/terms`);
  }

  /** Changes one grade's subjects from `termId` onwards (null: the current term). */
  setGradeSubjects(
    gradeId: string,
    programId: string | null,
    termId: string | null,
    cells: { subjectId: string; requirement: Requirement | null }[],
  ): Observable<GradeSubjectItem[]> {
    return this.http.put<GradeSubjectItem[]>(
      `${this.base}/grade-subjects/grades/${gradeId}`,
      cells,
      { params: toParams({ programId, termId }) },
    );
  }

  /** Changes one subject's grades from `termId` onwards. */
  setSubjectGrades(
    subjectId: string,
    programId: string | null,
    termId: string | null,
    cells: { gradeId: string; requirement: Requirement | null }[],
  ): Observable<GradeSubjectItem[]> {
    return this.http.put<GradeSubjectItem[]>(
      `${this.base}/grade-subjects/subjects/${subjectId}`,
      cells,
      { params: toParams({ programId, termId }) },
    );
  }

  offeringsMatrix(kind: OfferingKind, academicYearId: string | null): Observable<OfferingsMatrix> {
    return this.http.get<OfferingsMatrix>(`${this.base}/offerings/matrix`, {
      params: toParams({ kind, academicYearId }),
    });
  }

  setOffering(branchId: string, input: OfferingInput): Observable<unknown> {
    return this.http.put(`${this.base}/branches/${branchId}/offerings`, input);
  }

  // Facilities (BR-EDU-009)
  facilities(query: {
    branchId?: string | null;
    search?: string;
    status?: string | null;
    facilityTypeId?: string | null;
    page: number;
    pageSize: number;
  }): Observable<Page<FacilityItem>> {
    return this.http.get<Page<FacilityItem>>(`${this.base}/facilities`, {
      params: toParams(query),
    });
  }

  facility(branchId: string, id: string): Observable<FacilityDetails> {
    return this.http.get<FacilityDetails>(`${this.base}/branches/${branchId}/facilities/${id}`);
  }

  createFacility(branchId: string, input: FacilityInput): Observable<FacilityDetails> {
    return this.http.post<FacilityDetails>(`${this.base}/branches/${branchId}/facilities`, input);
  }

  updateFacility(
    branchId: string,
    id: string,
    input: FacilityInput,
    version: number,
  ): Observable<FacilityDetails> {
    return this.http.put<FacilityDetails>(
      `${this.base}/branches/${branchId}/facilities/${id}`,
      input,
      {
        headers: ifMatch(version),
      },
    );
  }

  setFacilityStatus(
    branchId: string,
    id: string,
    input: FacilityStatusInput,
  ): Observable<FacilityDetails> {
    return this.http.post<FacilityDetails>(
      `${this.base}/branches/${branchId}/facilities/${id}/status`,
      input,
    );
  }

  // Groups (BR-EDU-010)
  groups(query: {
    branchId?: string | null;
    academicYearId?: string | null;
    status?: string | null;
    search?: string;
    page: number;
    pageSize: number;
  }): Observable<Page<GroupItem>> {
    return this.http.get<Page<GroupItem>>(`${this.base}/groups`, { params: toParams(query) });
  }

  group(branchId: string, id: string): Observable<GroupDetails> {
    return this.http.get<GroupDetails>(`${this.base}/branches/${branchId}/groups/${id}`);
  }

  createGroup(branchId: string, input: GroupInput): Observable<GroupDetails> {
    return this.http.post<GroupDetails>(`${this.base}/branches/${branchId}/groups`, input);
  }

  updateGroup(
    branchId: string,
    id: string,
    input: GroupInput,
    version: number,
  ): Observable<GroupDetails> {
    return this.http.put<GroupDetails>(`${this.base}/branches/${branchId}/groups/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  setGroupStatus(branchId: string, id: string, status: GroupStatus): Observable<GroupDetails> {
    return this.http.post<GroupDetails>(`${this.base}/branches/${branchId}/groups/${id}/status`, {
      status,
    });
  }

  copyGroups(
    branchId: string,
    targetAcademicYearId: string,
    groupIds: string[],
  ): Observable<{ created: string[]; skippedCodes: string[] }> {
    return this.http.post<{ created: string[]; skippedCodes: string[] }>(
      `${this.base}/branches/${branchId}/groups/copy`,
      { targetAcademicYearId, groupIds },
    );
  }

  history(entity: string, id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.root}/audit`, {
      params: toParams({ entity, entityId: id, page, pageSize }),
    });
  }
}
