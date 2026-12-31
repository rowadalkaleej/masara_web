import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, inBranch, silentErrors, toParams } from '@core';
import { AuditPage, allPages } from '@shared';
import { Observable } from 'rxjs';
import {
  EnrolmentGroupOption,
  EnrolmentInput,
  EnrolmentItem,
  FamilyDetails,
  FamilyInput,
  FamilyName,
  GeneralGradeItem,
  GroupOption,
  GroupResultRow,
  GuardianItem,
  GuardianLinkInput,
  MasteryLevelItem,
  MyChildDetails,
  MyChildItem,
  MyContact,
  MyContactInput,
  NamedItem,
  Page,
  ParentAccount,
  ParentAccountInput,
  ParentDetails,
  ParentListItem,
  PreviousSchoolInput,
  PreviousSchoolItem,
  ScoreEntry,
  ScoreSheet,
  ScoreSheetAction,
  ScoreSheetSubject,
  SiblingItem,
  StudentDetails,
  StudentIdCodeSent,
  StudentInBranch,
  StudentInput,
  StudentListItem,
  StudentRelations,
  StudentStatus,
  SuspensionItem,
  YearOption,
  YearResultsWaiting,
  YearResultInput,
  YearResultItem,
  YearResults,
  YearWithTerms,
} from './models';

const ifMatch = (version: number) => ({ 'If-Match': `"${version}"` });

export interface StudentQuery {
  branchId: string;
  search?: string;
  status?: StudentStatus | null;
  academicYearId?: string | null;
  gradeId?: string | null;
  groupId?: string | null;
  page: number;
  pageSize: number;
}

/** Typed access to `/api/v1/students` and the Education reads its screens need. */
@Injectable({ providedIn: 'root' })
export class StudentsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/students`;

  // ------------------------------------------------------------ students (ST1)
  students(query: StudentQuery): Observable<Page<StudentListItem>> {
    return this.http.get<Page<StudentListItem>>(this.base, { params: toParams(query) });
  }

  assigned(query: StudentQuery): Observable<Page<StudentListItem>> {
    return this.http.get<Page<StudentListItem>>(`${this.base}/assigned`, {
      params: toParams(query),
    });
  }

  student(id: string): Observable<StudentDetails> {
    return this.http.get<StudentDetails>(`${this.base}/${id}`);
  }

  /** Registers the student with its guardians in one request (the API links them in the same transaction, so a
   * guardian error leaves no half-registered student). */
  register(
    branchId: string,
    student: StudentInput,
    status: StudentStatus | null = null,
    guardians: {
      userId: string | null;
      parent: ParentAccountInput | null;
      link: GuardianLinkInput;
    }[] = [],
  ): Observable<StudentDetails> {
    return this.http.post<StudentDetails>(this.base, { branchId, student, status, guardians });
  }

  update(s: StudentDetails, student: StudentInput): Observable<StudentDetails> {
    return this.http.put<StudentDetails>(`${this.base}/${s.id}`, student, {
      headers: ifMatch(s.version),
    });
  }

  setStatus(id: string, status: StudentStatus): Observable<StudentDetails> {
    return this.http.put<StudentDetails>(`${this.base}/${id}/status`, { status });
  }

  suspend({ id, branchId }: StudentInBranch, reason: string): Observable<StudentDetails> {
    return this.http.post<StudentDetails>(
      `${this.base}/${id}/suspension`,
      { reason },
      { context: inBranch(branchId) },
    );
  }

  liftSuspension({ id, branchId }: StudentInBranch): Observable<StudentDetails> {
    return this.http.post<StudentDetails>(`${this.base}/${id}/suspension/lift`, null, {
      context: inBranch(branchId),
    });
  }

  /** All of them, the newest first. */
  suspensions(id: string): Observable<SuspensionItem[]> {
    return this.http.get<SuspensionItem[]>(`${this.base}/${id}/suspensions`);
  }

  /** Raises no message of its own, as `relations`. The API goes by the branch of the student, whichever one is active. */
  history(id: string, page: number, pageSize: number): Observable<AuditPage> {
    return this.http.get<AuditPage>(`${this.base}/${id}/history`, {
      params: toParams({ page, pageSize }),
      context: silentErrors(),
    });
  }

  photoUrl(id: string): string {
    return `${this.base}/${id}/photo`;
  }

  photo(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/photo`, { responseType: 'blob' });
  }

  setPhoto(id: string, file: File): Observable<StudentDetails> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.put<StudentDetails>(`${this.base}/${id}/photo`, form);
  }

  removePhoto(id: string): Observable<StudentDetails> {
    return this.http.delete<StudentDetails>(`${this.base}/${id}/photo`);
  }

  requestIdCode(id: string): Observable<StudentIdCodeSent> {
    return this.http.post<StudentIdCodeSent>(`${this.base}/${id}/id-number/code`, null);
  }

  changeId(
    s: StudentDetails,
    idType: string,
    idNumber: string,
    code: string,
  ): Observable<StudentDetails> {
    return this.http.put<StudentDetails>(
      `${this.base}/${s.id}/id-number`,
      { idType, idNumber, code },
      { headers: ifMatch(s.version) },
    );
  }

  addPreviousSchool(id: string, input: PreviousSchoolInput): Observable<PreviousSchoolItem> {
    return this.http.post<PreviousSchoolItem>(`${this.base}/${id}/previous-schools`, input);
  }

  updatePreviousSchool(
    id: string,
    rowId: string,
    input: PreviousSchoolInput,
  ): Observable<PreviousSchoolItem> {
    return this.http.put<PreviousSchoolItem>(`${this.base}/${id}/previous-schools/${rowId}`, input);
  }

  removePreviousSchool(id: string, rowId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/previous-schools/${rowId}`);
  }

  // ------------------------------------------------------------ lists
  nationalities(): Observable<NamedItem[]> {
    return this.http.get<NamedItem[]>(`${this.base}/lists/nationalities`);
  }

  educationLevels(): Observable<NamedItem[]> {
    return this.http.get<NamedItem[]>(`${this.base}/lists/education-levels`);
  }

  /** Nationalities and education levels by their ids, inactive ones too. The names of a history raise no message. */
  listNames(ids: readonly string[]): Observable<Omit<NamedItem, 'code'>[]> {
    return this.http.get<Omit<NamedItem, 'code'>[]>(`${this.base}/lists/names`, {
      params: { ids },
      context: silentErrors(),
    });
  }

  /** Families by their ids, without those that this person may not read. */
  familyNames(ids: readonly string[]): Observable<FamilyName[]> {
    return this.http.get<FamilyName[]>(`${this.base}/families/names`, {
      params: { ids },
      context: silentErrors(),
    });
  }

  masteryLevels(): Observable<MasteryLevelItem[]> {
    return this.http.get<MasteryLevelItem[]>(`${this.base}/lists/mastery-levels`);
  }

  generalGrades(): Observable<GeneralGradeItem[]> {
    return this.http.get<GeneralGradeItem[]>(`${this.base}/lists/general-grades`);
  }

  // ------------------------------------------------------------ guardians, family, relations (ST2)
  guardians(id: string): Observable<GuardianItem[]> {
    return this.http.get<GuardianItem[]>(`${this.base}/${id}/parents`);
  }

  addGuardian(
    id: string,
    body: { userId: string | null; parent: ParentAccountInput | null; link: GuardianLinkInput },
  ): Observable<GuardianItem> {
    return this.http.post<GuardianItem>(`${this.base}/${id}/parents`, body);
  }

  updateGuardian(
    id: string,
    g: GuardianItem,
    parent: ParentAccountInput | null,
    link: GuardianLinkInput,
  ): Observable<GuardianItem> {
    return this.http.put<GuardianItem>(`${this.base}/${id}/parents/${g.userId}`, {
      parent,
      parentVersion: parent ? g.parent.version : null,
      link,
    });
  }

  removeGuardian(id: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/parents/${userId}`);
  }

  /** Raises no message of its own: the page says that it could not be read, or shows nothing to who may not read it. */
  relations(id: string): Observable<StudentRelations> {
    return this.http.get<StudentRelations>(`${this.base}/${id}/relations`, {
      context: silentErrors(),
    });
  }

  addSibling(id: string, otherStudentId: string): Observable<SiblingItem[]> {
    return this.http.post<SiblingItem[]>(`${this.base}/${id}/siblings`, {
      studentId: otherStudentId,
    });
  }

  removeSibling(id: string, otherId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/siblings/${otherId}`);
  }

  family(id: string): Observable<FamilyDetails> {
    return this.http.get<FamilyDetails>(`${this.base}/families/${id}`);
  }

  updateFamily(f: FamilyDetails, input: FamilyInput): Observable<FamilyDetails> {
    return this.http.put<FamilyDetails>(`${this.base}/families/${f.id}`, input, {
      headers: ifMatch(f.version),
    });
  }

  parents(
    branchId: string,
    query: { search?: string; page: number; pageSize: number },
  ): Observable<Page<ParentListItem>> {
    return this.http.get<Page<ParentListItem>>(`${this.base}/branches/${branchId}/parents`, {
      params: toParams(query),
    });
  }

  findParent(
    branchId: string,
    query: { nationalId?: string | null; phone?: string | null; email?: string | null },
  ): Observable<ParentAccount> {
    return this.http.get<ParentAccount>(`${this.base}/branches/${branchId}/parents/find`, {
      params: toParams(query),
    });
  }

  parent(branchId: string, userId: string): Observable<ParentDetails> {
    return this.http.get<ParentDetails>(`${this.base}/branches/${branchId}/parents/${userId}`);
  }

  // ------------------------------------------------------------ enrolment (ST3)
  enrolments(id: string): Observable<EnrolmentItem[]> {
    return this.http.get<EnrolmentItem[]>(`${this.base}/${id}/enrolments`);
  }

  enrol(id: string, input: EnrolmentInput): Observable<EnrolmentItem> {
    return this.http.post<EnrolmentItem>(`${this.base}/${id}/enrolments`, input);
  }

  move(
    enrolmentId: string,
    body: {
      groupId: string | null;
      gradeId: string | null;
      programId: string | null;
      fromTermId: string | null;
    },
  ): Observable<EnrolmentItem> {
    return this.http.post<EnrolmentItem>(`${this.base}/enrolments/${enrolmentId}/move`, body);
  }

  withdraw(enrolmentId: string, lastTermId: string | null): Observable<EnrolmentItem> {
    return this.http.post<EnrolmentItem>(`${this.base}/enrolments/${enrolmentId}/withdraw`, {
      lastTermId,
    });
  }

  transfer(
    id: string,
    body: {
      toBranchId: string;
      fromTermId: string | null;
      gradeId: string | null;
      groupId: string | null;
      programId: string | null;
    },
  ): Observable<EnrolmentItem> {
    return this.http.post<EnrolmentItem>(`${this.base}/${id}/transfer`, body);
  }

  enrolmentGroups(branchId: string, academicYearId: string): Observable<EnrolmentGroupOption[]> {
    return this.http.get<EnrolmentGroupOption[]>(
      `${this.base}/branches/${branchId}/enrolment-groups`,
      { params: toParams({ academicYearId }) },
    );
  }

  // ------------------------------------------------------------ Education reads
  /** The years are those of the organization. Whether they may be read goes by `branchId`, or by the active branch without one. */
  years(branchId?: string): Observable<YearOption[]> {
    return this.http.get<YearOption[]>(`${this.root}/education/academic-years`, {
      context: inBranch(branchId),
    });
  }

  /** The archived ones too, whose results can still be saved, approved and published. */
  allYears(): Observable<YearOption[]> {
    return this.http.get<YearOption[]>(`${this.root}/education/academic-years`, {
      params: toParams({ includeArchived: true }),
    });
  }

  year(id: string, branchId?: string): Observable<YearWithTerms> {
    return this.http.get<YearWithTerms>(`${this.root}/education/academic-years/${id}`, {
      context: inBranch(branchId),
    });
  }

  /** All groups of the branch in that year. */
  groups(branchId: string, academicYearId: string): Observable<GroupOption[]> {
    return allPages((page, pageSize) =>
      this.http.get<Page<GroupOption>>(`${this.root}/education/groups`, {
        params: toParams({ branchId, academicYearId, page, pageSize }),
      }),
    );
  }

  // ------------------------------------------------------------ scores and results (ST5)
  sheetSubjects(groupId: string, termId: string): Observable<ScoreSheetSubject[]> {
    return this.http.get<ScoreSheetSubject[]>(`${this.base}/score-sheets/subjects`, {
      params: toParams({ groupId, termId }),
    });
  }

  sheet(q: {
    groupId: string;
    termId: string;
    gradeSubjectId: string;
    period: number | null;
  }): Observable<ScoreSheet> {
    return this.http.get<ScoreSheet>(`${this.base}/score-sheets`, { params: toParams(q) });
  }

  saveSheet(body: {
    groupId: string;
    termId: string;
    gradeSubjectId: string;
    period: number | null;
    entries: ScoreEntry[];
  }): Observable<ScoreSheet> {
    return this.http.put<ScoreSheet>(`${this.base}/score-sheets`, body);
  }

  sheetAction(
    body: { groupId: string; termId: string; gradeSubjectId: string; period: number | null },
    action: ScoreSheetAction,
  ): Observable<ScoreSheet> {
    return this.http.post<ScoreSheet>(`${this.base}/score-sheets/${action.toLowerCase()}`, body);
  }

  /** Raises no message of its own, as `relations`. */
  results(id: string, academicYearId: string | null = null): Observable<YearResults[]> {
    return this.http.get<YearResults[]>(`${this.base}/${id}/results`, {
      params: toParams({ academicYearId }),
      context: silentErrors(),
    });
  }

  /** Every student's results for the group's year in one call (the approval screen). */
  groupResults(groupId: string): Observable<GroupResultRow[]> {
    return this.http.get<GroupResultRow[]>(`${this.base}/results/groups/${groupId}`);
  }

  /** Where year results wait to be approved, in the branches where the user may approve them. It raises no message of its own. */
  yearResultsWaiting(): Observable<YearResultsWaiting[]> {
    return this.http.get<YearResultsWaiting[]>(`${this.base}/results/waiting`, {
      context: silentErrors(),
    });
  }

  saveYearResult(
    enrolmentId: string,
    input: YearResultInput,
    version: number | null,
  ): Observable<YearResultItem> {
    return this.http.put<YearResultItem>(
      `${this.base}/enrolments/${enrolmentId}/year-result`,
      input,
      version === null ? {} : { headers: ifMatch(version) },
    );
  }

  yearResultAction(
    enrolmentId: string,
    action: 'approve' | 'publish',
    version: number,
  ): Observable<YearResultItem> {
    return this.http.post<YearResultItem>(
      `${this.base}/enrolments/${enrolmentId}/year-result/${action}`,
      null,
      { headers: ifMatch(version) },
    );
  }

  // ------------------------------------------------------------ parent area (ST4)
  myChildren(): Observable<MyChildItem[]> {
    return this.http.get<MyChildItem[]>(`${this.base}/my-children`);
  }

  myChild(id: string): Observable<MyChildDetails> {
    return this.http.get<MyChildDetails>(`${this.base}/my-children/${id}`);
  }

  myChildPhoto(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/my-children/${id}/photo`, { responseType: 'blob' });
  }

  myChildResults(id: string): Observable<YearResults[]> {
    return this.http.get<YearResults[]>(`${this.base}/my-children/${id}/results`);
  }

  // ------------------------------------------------------------ my contact (S7, Identity endpoints)

  myContact(): Observable<MyContact> {
    return this.http.get<MyContact>(`${this.root}/identity/me/contact`);
  }

  updateMyContact(input: MyContactInput): Observable<MyContact> {
    return this.http.put<MyContact>(`${this.root}/identity/me/contact`, input);
  }

  requestPhoneCode(phone: string): Observable<void> {
    return this.http.post<void>(`${this.root}/identity/me/phone/code`, { phone });
  }

  changeMyPhone(phone: string, code: string): Observable<MyContact> {
    return this.http.put<MyContact>(`${this.root}/identity/me/phone`, { phone, code });
  }
}
