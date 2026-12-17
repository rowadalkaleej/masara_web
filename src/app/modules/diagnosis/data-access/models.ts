/** Shapes of `/api/v1/diagnosis` (Diagnosis v2 step 1, backend.md §4). */

export type DiagnosisStatus = 'Draft' | 'Active' | 'Inactive';
export type DiagnosisNature = 'Clinical' | 'SchoolConcern';
export type ClassificationSystem = 'ICD10' | 'ICD11' | 'DSM5TR' | 'Other';

export const STATUSES: readonly DiagnosisStatus[] = ['Draft', 'Active', 'Inactive'];
export const NATURES: readonly DiagnosisNature[] = ['Clinical', 'SchoolConcern'];
export const SYSTEMS: readonly ClassificationSystem[] = ['ICD10', 'ICD11', 'DSM5TR', 'Other'];

/** Categories go at most three levels deep (C1). */
export const MAX_LEVEL = 3;

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** One kind of record that uses a category or diagnosis, e.g. `{ kind: 'diagnosis.subcategories', count: 2 }`. */
export interface UsageItem {
  kind: string;
  count: number;
}

export interface CategoryItem {
  id: string;
  parentId: string | null;
  level: number;
  code: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  sequence: number;
  isActive: boolean;
  childCount: number;
  diagnosisCount: number;
  createdAt: string;
  updatedAt: string | null;
  version: number;
}

export interface DiagnosisLookupItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  abbreviation: string | null;
  status: DiagnosisStatus;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  isActive: boolean;
  isEffectivelyActive: boolean;
}

/** A node of `GET categories/tree`. */
export interface CategoryNode {
  id: string;
  parentId: string | null;
  level: number;
  code: string;
  nameAr: string;
  nameEn: string;
  sequence: number;
  isActive: boolean;
  diagnosisCount: number;
  children: CategoryNode[];
  diagnoses: DiagnosisLookupItem[];
}

export interface CategoryInput {
  code: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  parentId: string | null;
}

/** A clinical classification (D2, O6): `code` is made by the system when saved, `standardCode` comes from the
 * reference (ICD-10 F84.0 …). Send `id` back for a row that stays. */
export interface Classification {
  id: string | null;
  code: string | null;
  system: ClassificationSystem;
  systemOther: string | null;
  standardCode: string;
  version: string | null;
  officialName: string;
  referenceUrl: string | null;
  notes: string | null;
}

export interface DiagnosisListItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  abbreviation: string | null;
  nature: DiagnosisNature;
  status: DiagnosisStatus;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  standardCodes: string[];
  sequence: number;
  updatedAt: string | null;
}

export interface CategoryPathItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  level: number;
}

export interface DiagnosisDetails {
  id: string;
  code: string;
  categoryId: string;
  categoryPath: CategoryPathItem[];
  nameAr: string;
  nameEn: string;
  shortNameAr: string | null;
  shortNameEn: string | null;
  abbreviation: string | null;
  nature: DiagnosisNature;
  descriptionAr: string | null;
  descriptionEn: string | null;
  sequence: number;
  status: DiagnosisStatus;
  activatedAt: string | null;
  activatedBy: string | null;
  classifications: Classification[];
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  version: number;
}

export interface DiagnosisInput {
  code: string;
  categoryId: string;
  nameAr: string;
  nameEn: string;
  shortNameAr: string | null;
  shortNameEn: string | null;
  abbreviation: string | null;
  nature: DiagnosisNature;
  descriptionAr: string | null;
  descriptionEn: string | null;
  classifications: Classification[];
}

export interface DiagnosisQuery {
  search?: string;
  categoryId?: string | null;
  status?: DiagnosisStatus | null;
  nature?: DiagnosisNature | null;
  sort?: string | null;
  page: number;
  pageSize: number;
}
