/** The company profile (BR-ORG-001) as `GET organization/company` returns it. */
export interface CompanyDetails {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
  logoVersion: string | null;
  isActive: boolean;
  createdAt: string;
  version: number;
}

export interface CompanyInput {
  nameAr: string;
  nameEn: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface BranchListItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  city: string;
  isActive: boolean;
  managerUserId: string | null;
  managerName: string | null;
  createdAt: string;
}

/** The branch manager; `hasBranchRole` false means "manager by name only" (decision D1). */
export interface BranchManager {
  userId: string;
  fullName: string;
  email: string;
  isActive: boolean;
  hasBranchRole: boolean;
}

export interface BranchDetails {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  city: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
  logoVersion: string | null;
  isActive: boolean;
  deactivatedAt: string | null;
  manager: BranchManager | null;
  createdAt: string;
  version: number;
}

export interface BranchInput {
  nameAr: string;
  nameEn: string;
  city: string;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
}

export interface BranchListQuery {
  page: number;
  pageSize: number;
  sort?: string;
  search?: string;
  city?: string | null;
  status?: 'active' | 'inactive' | null;
}
