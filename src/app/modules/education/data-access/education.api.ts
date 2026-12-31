import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, silentErrors, toParams } from '@core';
import { AuditPage, allPages } from '@shared';
import { Observable } from 'rxjs';
import {
  AcademicYearDetails,
  CopyAssignmentsResult,
  CreateTeacherInput,
  MyTeaching,
  TeacherDetails,
  TeacherItem,
  TeacherOption,
  TeacherSpecializationInput,
  TeachingAssignmentInput,
  TeachingAssignmentItem,
  TeachingAssignmentSaved,
  TeachingCoverage,
  AcademicYearInput,
  AcademicYearItem,
  GradeSubjectItem,
  GradeSubjectScale,
  GradeSubjectScaleInput,
  GradeSubjectTermItem,
  GroupDetails,
  GroupInput,
  GroupItem,
  GroupName,
  GroupStatus,
  Page,
  Requirement,
  SpecialistItem,
  StaffWithoutSpecialization,
  TermInput,
  TermItem,
} from './models';

/** The version a change is based on, as the API reads it. */
export const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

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

  createTerm(yearId: string, input: TermInput): Observable<TermItem> {
    return this.http.post<TermItem>(`${this.base}/academic-years/${yearId}/terms`, input);
  }

  updateTerm(term: TermItem, input: TermInput): Observable<TermItem> {
    return this.http.put<TermItem>(`${this.base}/terms/${term.id}`, input, {
      headers: ifMatch(term.version),
    });
  }

  deleteTerm(term: TermItem): Observable<void> {
    return this.http.delete<void>(`${this.base}/terms/${term.id}`);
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

  /** Those of every program, and those that hold for all. */
  allGradeSubjects(): Observable<GradeSubjectItem[]> {
    return this.http.get<GradeSubjectItem[]>(`${this.base}/grade-subjects`, {
      params: { allPrograms: true },
    });
  }

  /** A grade subject's scale and term components (students plan S15). */
  gradeSubjectScale(id: string): Observable<GradeSubjectScale> {
    return this.http.get<GradeSubjectScale>(`${this.base}/grade-subjects/${id}/scale`);
  }

  setGradeSubjectScale(
    id: string,
    input: GradeSubjectScaleInput,
    version: number,
  ): Observable<GradeSubjectScale> {
    return this.http.put<GradeSubjectScale>(`${this.base}/grade-subjects/${id}/scale`, input, {
      headers: ifMatch(version),
    });
  }

  /** The terms a grade-subject change can start from (plans/grade-subject-terms). */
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

  /** All groups of the branch in that year. */
  allGroups(branchId: string, academicYearId: string): Observable<GroupItem[]> {
    return allPages((page, pageSize) => this.groups({ branchId, academicYearId, page, pageSize }));
  }

  /** Groups by their ids, without those of a branch that this person may not see. */
  groupNames(ids: readonly string[]): Observable<GroupName[]> {
    return this.http.get<GroupName[]>(`${this.base}/groups/names`, {
      params: { ids },
      context: silentErrors(),
    });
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

  // Teachers (teachers plan WT2)
  teachers(
    branchId: string,
    query: {
      search?: string;
      subjectId?: string | null;
      gradeId?: string | null;
      page: number;
      pageSize: number;
    },
  ): Observable<Page<TeacherItem>> {
    return this.http.get<Page<TeacherItem>>(`${this.base}/branches/${branchId}/teachers`, {
      params: toParams(query),
    });
  }

  teacherLookup(
    branchId: string,
    query: { gradeSubjectId?: string | null; gradeId?: string | null; search?: string },
  ): Observable<TeacherOption[]> {
    return this.http.get<TeacherOption[]>(`${this.base}/branches/${branchId}/teachers/lookup`, {
      params: toParams(query),
    });
  }

  teacher(branchId: string, userId: string): Observable<TeacherDetails> {
    return this.http.get<TeacherDetails>(`${this.base}/branches/${branchId}/teachers/${userId}`);
  }

  createTeacher(branchId: string, input: CreateTeacherInput): Observable<TeacherDetails> {
    return this.http.post<TeacherDetails>(`${this.base}/branches/${branchId}/teachers`, input);
  }

  setSpecialization(
    branchId: string,
    userId: string,
    input: TeacherSpecializationInput,
  ): Observable<TeacherDetails> {
    return this.http.put<TeacherDetails>(
      `${this.base}/branches/${branchId}/teachers/${userId}/specialization`,
      input,
    );
  }

  // Specialists: who can be on a care team without teaching
  specialists(
    branchId: string,
    query: { search?: string; page: number; pageSize: number },
  ): Observable<Page<SpecialistItem>> {
    return this.http.get<Page<SpecialistItem>>(`${this.base}/branches/${branchId}/specialists`, {
      params: toParams(query),
    });
  }

  /** Replaces every specialization of the person; none is allowed. */
  setSpecialistSpecializations(
    branchId: string,
    userId: string,
    specializationIds: string[],
  ): Observable<SpecialistItem> {
    return this.http.put<SpecialistItem>(
      `${this.base}/branches/${branchId}/specialists/${userId}/specializations`,
      { specializationIds },
    );
  }

  /** The page itself says when it failed. */
  staffWithoutSpecialization(branchId: string): Observable<StaffWithoutSpecialization[]> {
    return this.http.get<StaffWithoutSpecialization[]>(
      `${this.base}/branches/${branchId}/staff-without-specialization`,
      { context: silentErrors() },
    );
  }

  // Teaching assignments (WT3)
  assignments(
    branchId: string,
    query: {
      academicYearId?: string | null;
      termId?: string | null;
      userId?: string | null;
      gradeId?: string | null;
      subjectId?: string | null;
      groupId?: string | null;
      kind?: string | null;
    },
  ): Observable<TeachingAssignmentItem[]> {
    return this.http.get<TeachingAssignmentItem[]>(
      `${this.base}/branches/${branchId}/assignments`,
      {
        params: toParams(query),
      },
    );
  }

  coverage(
    branchId: string,
    academicYearId: string | null,
    termId: string | null,
  ): Observable<TeachingCoverage> {
    return this.http.get<TeachingCoverage>(
      `${this.base}/branches/${branchId}/assignments/coverage`,
      { params: toParams({ academicYearId, termId }) },
    );
  }

  createAssignment(
    branchId: string,
    input: TeachingAssignmentInput,
  ): Observable<TeachingAssignmentSaved> {
    return this.http.post<TeachingAssignmentSaved>(
      `${this.base}/branches/${branchId}/assignments`,
      input,
    );
  }

  updateAssignment(
    branchId: string,
    a: TeachingAssignmentItem,
    change: { role: string; note: string | null; endTermId: string | null },
  ): Observable<TeachingAssignmentItem> {
    return this.http.put<TeachingAssignmentItem>(
      `${this.base}/branches/${branchId}/assignments/${a.id}`,
      change,
      { headers: ifMatch(a.version) },
    );
  }

  endAssignment(
    branchId: string,
    id: string,
    termId: string,
  ): Observable<{ removed: boolean; assignment: TeachingAssignmentItem | null }> {
    return this.http.post<{ removed: boolean; assignment: TeachingAssignmentItem | null }>(
      `${this.base}/branches/${branchId}/assignments/${id}/end`,
      { termId },
    );
  }

  deleteAssignment(branchId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/branches/${branchId}/assignments/${id}`);
  }

  copyAssignments(
    branchId: string,
    fromAcademicYearId: string,
    toAcademicYearId: string,
  ): Observable<CopyAssignmentsResult> {
    return this.http.post<CopyAssignmentsResult>(
      `${this.base}/branches/${branchId}/assignments/copy`,
      { fromAcademicYearId, toAcademicYearId },
    );
  }

  // My teaching (WT4)
  myTeaching(
    branchId: string,
    academicYearId: string | null,
    termId: string | null,
  ): Observable<MyTeaching> {
    return this.http.get<MyTeaching>(`${this.base}/me/teaching`, {
      params: toParams({ branchId, academicYearId, termId }),
    });
  }

  /** Of what belongs to no branch. Raises no message of its own, as `AuditTable` says it. */
  history(entity: string, id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.root}/audit`, {
      params: toParams({ entity, entityId: id, page, pageSize }),
      context: silentErrors(),
    });
  }

  /** The API goes by the branch of the group, whichever one is active. Raises no message of its own either. */
  groupHistory(id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.base}/groups/${id}/history`, {
      params: toParams({ page, pageSize }),
      context: silentErrors(),
    });
  }
}
