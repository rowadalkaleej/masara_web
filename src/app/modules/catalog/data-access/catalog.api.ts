import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { MatrixBranchColumn, MatrixSelection, SelectionStatus } from '@shared/definitions-ui';
import { Observable } from 'rxjs';

/** The code of the Academic domain, the only one whose goals name a subject. */
export const ACADEMIC = 'ACD';

export type ServiceKind =
  | 'AssessmentType'
  | 'PlanType'
  | 'Service'
  | 'Specialization'
  | 'AssistiveToolCategory'
  | 'AssistiveTool';

export interface ServiceMatrix {
  kind: ServiceKind;
  branches: MatrixBranchColumn[];
  cells: MatrixSelection[];
}

export interface BranchServiceInput {
  kind: ServiceKind;
  definitionId: string;
  status: SelectionStatus;
  unavailableUntil?: string | null;
  noteAr?: string | null;
  noteEn?: string | null;
}

/** What the ratings `from` to `to` mean. */
export interface RatingMeaning {
  id: string;
  from: number;
  to: number;
  nameAr: string;
  nameEn: string;
  isReviewed: boolean;
  version: number;
}

export interface RatingScale {
  lowest: number;
  highest: number;
  meanings: RatingMeaning[];
}

/** An entry of the standard set, as its page lists it. */
export interface StandardEntry {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId: string | null;
  isActive: boolean;
  isEffectivelyActive: boolean;
  isReviewed: boolean;
  attributes: Record<string, unknown>;
}

/** The marked entries of one entry kind. Every kind that can be marked is returned, the empty ones included. */
export interface StandardSetKind {
  type: string;
  segment: string;
  entries: StandardEntry[];
}

/** An entry a medical category or diagnosis is linked to. An inherited link is the category's, and removed there. */
export interface LinkedEntry extends StandardEntry {
  isInherited: boolean;
}

/** The links of a medical category or diagnosis. Every kind that can be linked is returned, the empty ones included. */
export interface MedicalLinksPage {
  kinds: { type: string; segment: string; entries: LinkedEntry[] }[];
  warnings: string[];
}

/** An Age range as read with an entry linked to it. The end is not included. */
export interface LinkedAgeRange extends EntryName {
  startMonths: number;
  endMonths: number;
  isActive: boolean;
}

/** What is linked to an Age range. Every kind that can be linked is returned, the empty ones included. */
export interface AgeRangeLinks {
  /** The template a new IEP of this age starts on. None: the standard one. */
  defaultTemplateId?: string | null;
  kinds: StandardSetKind[];
}

/** A template as offered to a new IEP. Its settings are the attributes, null where a rule is off. */
export interface OfferedTemplate extends EntryName {
  isStandard: boolean;
  isReviewed: boolean;
  settings: Record<string, unknown>;
  ageRanges: LinkedAgeRange[];
  /** The Age ranges it is the default of. */
  defaultOf: string[];
}

/** A link that is missing in the catalog, with the entry to open to add it. */
export interface CatalogGap {
  gap: string;
  type: string;
  segment: string;
  entry: EntryName;
}

/** A text in either language or both; one that was not written is null or left out. */
export interface LocalizedText {
  ar?: string | null;
  en?: string | null;
}

export interface EntryName {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

/** What the student does, in which condition, and how well. */
export interface ObjectiveWording {
  performance: LocalizedText;
  condition: LocalizedText;
  criterion: LocalizedText;
}

/** An active objective linked to a skill item, with what an IEP copies from it. */
export interface SkillItemObjective extends ObjectiveWording {
  id: string;
  code: string;
  goal: EntryName & { domain: EntryName; subjectId: string | null };
  measurementType: string;
  /** For a quantity without its own, the target of the skill item. */
  target: number | null;
  /** Null when it carries none: the IEP then uses the rule of its template. */
  masteryRule: { percent?: number; sessions: number; consecutive: boolean } | null;
  suggestedStrategy: EntryName | null;
  suggestedFamilyActivity: LocalizedText | null;
  isReviewed: boolean;
  /** From the youngest. None: the objective fits every age. */
  ageRanges: LinkedAgeRange[];
}

/** An approved Pending objective that waits for the decision whether it joins the catalog. */
export interface OwnTextItem {
  id: string;
  iepId: string;
  approvedAt: string;
  wording: ObjectiveWording;
  skillItem: EntryName & { type: string; skillArea: EntryName; domain: EntryName };
}

export interface OwnTextPageResponse {
  items: OwnTextItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** The goal is needed to join the catalog; only an edited text sends its wording. */
export type OwnTextDecision =
  | { decision: 'AddAsIs'; goalId: string }
  | { decision: 'EditAndAdd'; goalId: string; wording: ObjectiveWording }
  | { decision: 'KeepOnIepOnly' };

/**
 * Catalog HTTP beyond the definition types: branch services (FR-SEC-150…153), rating scale, standard set, links of
 * a category or diagnosis, gaps, own text, links of an Age range, offered IEP templates.
 */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/catalog`;

  servicesMatrix(kind: ServiceKind): Observable<ServiceMatrix> {
    return this.http.get<ServiceMatrix>(`${this.base}/branch-services/matrix`, {
      params: { kind },
    });
  }

  setService(branchId: string, input: BranchServiceInput): Observable<unknown> {
    return this.http.put(`${this.base}/branches/${branchId}/services`, input);
  }

  /** The 0 to 10 scale with its meanings, which are edited as definitions of type `catalog.rating_meaning`. */
  ratingScale(): Observable<RatingScale> {
    return this.http.get<RatingScale>(`${this.base}/rating-scale`);
  }

  standardSet(): Observable<{ kinds: StandardSetKind[] }> {
    return this.http.get<{ kinds: StandardSetKind[] }>(`${this.base}/standard-set`);
  }

  addToStandardSet(entryId: string): Observable<unknown> {
    return this.http.put(`${this.base}/standard-set/${entryId}`, null);
  }

  removeFromStandardSet(entryId: string): Observable<unknown> {
    return this.http.delete(`${this.base}/standard-set/${entryId}`);
  }

  /** `medical` is the route of a category or diagnosis under the catalog, such as `medical-diagnoses/{id}`. */
  medicalLinks(medical: string): Observable<MedicalLinksPage> {
    return this.http.get<MedicalLinksPage>(`${this.base}/${medical}/links`);
  }

  /** Answers with the links after the change, as the removal does. */
  addMedicalLink(medical: string, entryId: string): Observable<MedicalLinksPage> {
    return this.http.put<MedicalLinksPage>(`${this.base}/${medical}/links/${entryId}`, null);
  }

  removeMedicalLink(medical: string, entryId: string): Observable<MedicalLinksPage> {
    return this.http.delete<MedicalLinksPage>(`${this.base}/${medical}/links/${entryId}`);
  }

  ageRangeLinks(ageRangeId: string): Observable<AgeRangeLinks> {
    return this.http.get<AgeRangeLinks>(`${this.base}/age-ranges/${ageRangeId}/links`);
  }

  /** Answers with the links after the change. */
  setDefaultTemplate(ageRangeId: string, templateId: string): Observable<AgeRangeLinks> {
    return this.http.put<AgeRangeLinks>(
      `${this.base}/age-ranges/${ageRangeId}/default-template/${templateId}`,
      null,
    );
  }

  /** The active templates, the standard one first. */
  offeredTemplates(): Observable<OfferedTemplate[]> {
    return this.http.get<OfferedTemplate[]>(`${this.base}/iep-templates/offered`);
  }

  /** The gaps of the whole catalog, by kind of gap and then by code. */
  gaps(): Observable<CatalogGap[]> {
    return this.http.get<CatalogGap[]>(`${this.base}/gaps`);
  }

  /** The active objectives linked to a skill item, by code. */
  skillItemObjectives(skillItemId: string): Observable<SkillItemObjective[]> {
    return this.http.get<SkillItemObjective[]>(
      `${this.base}/skill-items/${skillItemId}/objectives`,
    );
  }

  /** The own text waiting for a decision, the longest waiting first. */
  ownText(page: number, pageSize: number): Observable<OwnTextPageResponse> {
    return this.http.get<OwnTextPageResponse>(`${this.base}/own-text`, {
      params: { page, pageSize },
    });
  }

  decideOwnText(id: string, decision: OwnTextDecision): Observable<{ objectiveId: string | null }> {
    return this.http.post<{ objectiveId: string | null }>(
      `${this.base}/own-text/${id}/decision`,
      decision,
    );
  }
}
