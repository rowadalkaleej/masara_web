/** A definition as pickers and other modules see it (`DefinitionSummary` in the API). */
export interface DefinitionSummary {
  id: string;
  type: string;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId: string | null;
  sequence: number;
  isActive: boolean;
  isEffectivelyActive: boolean;
}

/** A row of a definition list. `attributes` holds the type's typed values. */
export interface DefinitionListItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId: string | null;
  sequence: number;
  isActive: boolean;
  isEffectivelyActive: boolean;
  isReviewed: boolean;
  revision: number;
  childCount: number;
  attributes: Record<string, unknown>;
  /** The link sets the type shows in lists: name → linked definitions. */
  links?: Record<string, DefinitionSummary[]>;
  createdAt: string;
}

export interface DefinitionDetails {
  id: string;
  type: string;
  code: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  parentId: string | null;
  ancestors: DefinitionSummary[];
  sequence: number;
  isActive: boolean;
  isEffectivelyActive: boolean;
  attributes: Record<string, unknown>;
  /** Reference attributes resolved: attribute name → the referenced definition. */
  references: Record<string, DefinitionSummary[]>;
  /** Link sets (owned and inverse): name → linked definitions. */
  links: Record<string, DefinitionSummary[]>;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedByNameEn: string | null;
  revision: number;
  createdAt: string;
  createdBy: string | null;
  version: number;
  /** Codes of what the entry misses. Never a reason why it could not be saved or used. */
  warnings?: string[];
}

export interface DefinitionInput {
  code?: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  parentId?: string | null;
  attributes?: Record<string, unknown>;
  links?: Record<string, string[]>;
  changeNote?: string | null;
}

export interface DefinitionRevision {
  revision: number;
  content: Record<string, unknown>;
  changeNote: string | null;
  createdAt: string;
  createdBy: string | null;
  createdByName: string | null;
  createdByNameEn: string | null;
}

/** How many rows of one kind use a definition: a definition type, a link set or a table. */
export interface UsageCount {
  kind: string;
  count: number;
}

export interface DefinitionPage {
  items: DefinitionListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface DefinitionListQuery {
  page: number;
  pageSize: number;
  sort?: string;
  search?: string;
  status?: 'active' | 'inactive' | null;
  review?: 'needed' | 'done' | null;
  parentId?: string | null;
  roots?: boolean;
  ancestorId?: string | null;
  /** Filterable attributes of the type, by name. */
  [attribute: string]: unknown;
}

export interface LookupQuery {
  search?: string;
  parentId?: string | null;
  ancestorId?: string | null;
  includeInactive?: boolean;
  ids?: readonly string[];
  limit?: number;
}
