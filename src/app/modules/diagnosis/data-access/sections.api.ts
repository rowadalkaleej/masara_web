import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, toParams } from '@core';
import { Observable } from 'rxjs';
import { ifMatch } from './diagnosis.api';
import { CatalogName, EducationalDiagnosis } from './models';
import {
  ChecklistOption,
  ItemOption,
  ProposalInput,
  SectionCandidate,
  SectionDetails,
  SectionInput,
  SectionOption,
  SectionToReassign,
} from './section-models';

/** What a change is made to: its id, and the version it was read with. */
type Versioned = Pick<SectionDetails, 'id' | 'version'>;

/** HTTP calls of the diagnosis sections. */
@Injectable({ providedIn: 'root' })
export class SectionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/diagnosis`;
  private readonly sectionsUrl = `${this.base}/sections`;
  private readonly diagnosesUrl = `${this.base}/educational-diagnoses`;

  /** The disciplines that can still be picked, the suggested ones first. */
  options(diagnosisId: string): Observable<SectionOption[]> {
    return this.http.get<SectionOption[]>(`${this.diagnosesUrl}/${diagnosisId}/section-options`);
  }

  /** The staff of the student's branch, matching first. At most `CANDIDATES_MAX`. */
  assignees(diagnosisId: string, search: string): Observable<SectionCandidate[]> {
    return this.http.get<SectionCandidate[]>(`${this.diagnosesUrl}/${diagnosisId}/assignees`, {
      params: toParams({ search }),
    });
  }

  /** Without an assignee the Supervisors fill the section. */
  pick(
    diagnosis: Pick<EducationalDiagnosis, 'id' | 'version'>,
    disciplineId: string,
    assigneeId: string | null,
  ): Observable<EducationalDiagnosis> {
    return this.http.post<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${diagnosis.id}/sections`,
      { disciplineId, assigneeId },
      { headers: ifMatch(diagnosis.version) },
    );
  }

  cancelDiagnosis(
    diagnosis: Pick<EducationalDiagnosis, 'id' | 'version'>,
    reason: string | null,
  ): Observable<EducationalDiagnosis> {
    return this.http.post<EducationalDiagnosis>(
      `${this.diagnosesUrl}/${diagnosis.id}/cancel`,
      { reason },
      { headers: ifMatch(diagnosis.version) },
    );
  }

  section(id: string): Observable<SectionDetails> {
    return this.http.get<SectionDetails>(`${this.sectionsUrl}/${id}`);
  }

  assign(section: Versioned, assigneeId: string | null): Observable<SectionDetails> {
    return this.http.put<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/assignee`,
      { assigneeId },
      { headers: ifMatch(section.version) },
    );
  }

  save(section: Versioned, input: SectionInput): Observable<SectionDetails> {
    return this.http.put<SectionDetails>(`${this.sectionsUrl}/${section.id}`, input, {
      headers: ifMatch(section.version),
    });
  }

  /** The tools that can be recorded: those of the discipline, and those of none. */
  toolOptions(id: string): Observable<CatalogName[]> {
    return this.http.get<CatalogName[]>(`${this.sectionsUrl}/${id}/tool-options`);
  }

  /** The skill items that can be added: offered for the discipline, and not on the section yet. */
  itemOptions(id: string): Observable<ItemOption[]> {
    return this.http.get<ItemOption[]>(`${this.sectionsUrl}/${id}/item-options`);
  }

  addItems(section: Versioned, skillItemIds: string[]): Observable<SectionDetails> {
    return this.http.post<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/items`,
      { skillItemIds },
      { headers: ifMatch(section.version) },
    );
  }

  removeItem(section: Versioned, itemId: string): Observable<SectionDetails> {
    return this.http.post<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/items/${itemId}/remove`,
      null,
      { headers: ifMatch(section.version) },
    );
  }

  /** The active checklists of the section's discipline that are not on it. */
  checklistOptions(id: string): Observable<ChecklistOption[]> {
    return this.http.get<ChecklistOption[]>(`${this.sectionsUrl}/${id}/checklist-options`);
  }

  addChecklist(section: Versioned, checklistId: string): Observable<SectionDetails> {
    return this.http.post<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/checklists`,
      { checklistId },
      { headers: ifMatch(section.version) },
    );
  }

  /** Without a file the one already attached is kept. */
  saveOutsideReport(
    section: Versioned,
    centreName: string,
    file: File | null,
  ): Observable<SectionDetails> {
    const form = new FormData();
    form.append('centreName', centreName);
    if (file) form.append('file', file, file.name);
    return this.http.put<SectionDetails>(`${this.sectionsUrl}/${section.id}/outside-report`, form, {
      headers: ifMatch(section.version),
    });
  }

  /** The file itself. The API logs each opening, so ask only when the user does. */
  outsideReportFile(id: string): Observable<Blob> {
    return this.http.get(`${this.sectionsUrl}/${id}/outside-report/file`, { responseType: 'blob' });
  }

  /** With one proposal for each weak point, and one for each strength to add to the IEP. */
  sign(section: Versioned, proposals: ProposalInput[]): Observable<SectionDetails> {
    return this.http.post<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/sign`,
      { proposals },
      { headers: ifMatch(section.version) },
    );
  }

  returnSection(section: Versioned, reason: string): Observable<SectionDetails> {
    return this.http.post<SectionDetails>(
      `${this.sectionsUrl}/${section.id}/return`,
      { reason },
      { headers: ifMatch(section.version) },
    );
  }

  /** The unsigned sections whose assignee left the care team, of the students the caller supervises. */
  toReassign(): Observable<SectionToReassign[]> {
    return this.http.get<SectionToReassign[]>(`${this.sectionsUrl}/to-reassign`);
  }
}
