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
  managerNameEn: string | null;
  createdAt: string;
}

/** The branch manager; `hasManagerRole` false: not Branch Manager there, so the page warns (decision D1). */
export interface BranchManager {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  isActive: boolean;
  hasManagerRole: boolean;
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

export interface RoleName {
  id: string;
  nameAr: string;
  nameEn: string;
}

/** A user who holds at least one role in the branch, with those roles. */
export interface BranchUser {
  id: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  isActive: boolean;
  roles: RoleName[];
}

/** A user as a picker offers it. */
export interface UserOption {
  id: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
}

export interface OverviewBranch {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  city: string;
  isActive: boolean;
  managerName: string | null;
  managerNameEn: string | null;
  userCount: number;
}

/** `GET organization/overview`, organization-wide holders only. */
export interface OrganizationOverview {
  branchCount: number;
  activeBranchCount: number;
  userCount: number;
  branches: OverviewBranch[];
}
