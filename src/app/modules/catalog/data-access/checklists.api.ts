import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { DefinitionDetails, DefinitionInput } from '@shared';
import { Observable } from 'rxjs';
import { EntryName, LocalizedText } from './catalog.api';

/** Reach this percent in this many sessions, in a row or not. */
export interface ChecklistMasteryRule {
  percent: number;
  sessions: number;
  consecutive: boolean;
}

/** An item as the API reads it. The goal and what comes with it are null when it has none. */
export interface ChecklistItem {
  /** The skill item. */
  id: string;
  /** Where it is filled in. */
  section: LocalizedText;
  name: LocalizedText;
  type: string;
  unit: LocalizedText | null;
  target: number | null;
  direction: string | null;
  ageFromMonths: number | null;
  ageToMonths: number | null;
  /** Where its result is counted. */
  skillArea: EntryName;
  goal: LocalizedText | null;
  goalId: string | null;
  subject: string | null;
  strategy: EntryName | null;
  homeActivity: LocalizedText | null;
  objectiveId: string | null;
}

/** The items filled in together, in the order of the tool. */
export interface ChecklistSection {
  name: LocalizedText;
  items: ChecklistItem[];
}

export interface ChecklistDetails extends DefinitionDetails {
  currentVersion: number;
  /** A diagnosis started with it, so an edit makes a new version. */
  currentVersionIsUsed: boolean;
  sections: ChecklistSection[];
}

/** An item as it is sent. Without an id it is a new skill item. */
export interface ChecklistItemInput {
  id: string | null;
  section: LocalizedText | null;
  name: LocalizedText | null;
  type: string;
  unit: LocalizedText | null;
  target: number | null;
  direction: string | null;
  ageFromMonths: number | null;
  ageToMonths: number | null;
  skillArea: string | null;
  goal: LocalizedText | null;
  subject: string | null;
  strategy: string | null;
  homeActivity: LocalizedText | null;
}

/** The whole checklist: every item is sent, in the order of the tool. */
export interface ChecklistInput extends DefinitionInput {
  items: ChecklistItemInput[];
}

export interface ChecklistVersionSummary {
  number: number;
  isCurrent: boolean;
  isUsed: boolean;
  itemCount: number;
  createdAt: string;
  createdBy: string | null;
  createdByName: string | null;
  createdByNameEn: string | null;
}

/** A version with its own name, mastery rule, items, sections and skill areas. */
export interface ChecklistVersion {
  checklistId: string;
  number: number;
  isCurrent: boolean;
  isUsed: boolean;
  createdAt: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  discipline: EntryName;
  masteryRule: ChecklistMasteryRule;
  sections: ChecklistSection[];
}

/** A column of the Excel file, in the order of the template. */
export type ChecklistFileColumn =
  | 'sectionAr'
  | 'sectionEn'
  | 'ageRange'
  | 'itemAr'
  | 'itemEn'
  | 'skillArea'
  | 'goalAr'
  | 'goalEn'
  | 'strategy'
  | 'homeActivityAr'
  | 'homeActivityEn';

/** An error or a notice about a file. */
export interface ChecklistFileProblem {
  /** The row of the sheet; null when it is about the file. */
  row: number | null;
  /** Null when it is about the row or the file. */
  column: ChecklistFileColumn | null;
  code: string;
}

/** A row of the file as it was read. A text without English has the Arabic in both. */
export interface ChecklistFileRow {
  row: number;
  section: LocalizedText | null;
  /** As written, like the other two texts: shown when nothing matches. */
  ageRangeText: string | null;
  ageFromMonths: number | null;
  ageToMonths: number | null;
  item: LocalizedText | null;
  skillAreaText: string | null;
  skillArea: EntryName | null;
  goal: LocalizedText | null;
  strategyText: string | null;
  strategy: EntryName | null;
  homeActivity: LocalizedText | null;
}

/** What confirming the file would do. Nothing is saved yet. */
export interface ChecklistLoadPreview {
  canConfirm: boolean;
  rows: ChecklistFileRow[];
  errors: ChecklistFileProblem[];
  notices: ChecklistFileProblem[];
}

/** The largest file the API reads. */
export const MAX_CHECKLIST_FILE_BYTES = 2 * 1024 * 1024;

/**
 * The versions of a checklist, and loading one from an Excel file. The checklist itself is read and saved as a
 * definition of type `catalog.checklist`.
 */
@Injectable({ providedIn: 'root' })
export class ChecklistsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/catalog/checklists`;

  /** The newest first. */
  versions(id: string): Observable<ChecklistVersionSummary[]> {
    return this.http.get<ChecklistVersionSummary[]>(`${this.base}/${id}/versions`);
  }

  version(id: string, number: number | string): Observable<ChecklistVersion> {
    return this.http.get<ChecklistVersion>(`${this.base}/${id}/versions/${number}`);
  }

  /** The empty Excel file to fill in. */
  template(): Observable<Blob> {
    return this.http.get(`${this.base}/template`, { responseType: 'blob' });
  }

  /** For a new checklist, or for a new version of the one with this id. */
  previewLoad(
    id: string | null,
    input: DefinitionInput,
    file: File,
  ): Observable<ChecklistLoadPreview> {
    return this.http.post<ChecklistLoadPreview>(
      `${this.loadUrl(id)}/preview`,
      this.loadForm(input, file),
    );
  }

  /** Saves everything in the file at once, or nothing. `existing` is the checklist that gets a new version. */
  load(
    existing: Pick<ChecklistDetails, 'id' | 'version'> | null,
    input: DefinitionInput,
    file: File,
  ): Observable<ChecklistDetails> {
    return this.http.post<ChecklistDetails>(
      this.loadUrl(existing?.id ?? null),
      this.loadForm(input, file),
      existing ? { headers: { 'If-Match': `"${existing.version}"` } } : {},
    );
  }

  private loadUrl(id: string | null): string {
    return id ? `${this.base}/${id}/load` : `${this.base}/load`;
  }

  private loadForm(input: DefinitionInput, file: File): FormData {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('checklist', JSON.stringify(input));
    return form;
  }
}
