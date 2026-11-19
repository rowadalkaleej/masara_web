import { RoleName } from '@core';

export type AccessLevel = 'platform' | 'company' | 'branch';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface RoleListItem {
  id: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  level: AccessLevel;
  isSystem: boolean;
  systemKey: string | null;
  isActive: boolean;
  userCount: number;
  permissionCount: number;
}

export interface RoleDetails {
  id: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  level: AccessLevel;
  isSystem: boolean;
  systemKey: string | null;
  isActive: boolean;
  isEditable: boolean;
  permissions: string[];
  userCount: number;
  createdAt: string;
  version: number;
}

export interface PermissionItem {
  code: string;
  minimumLevel: AccessLevel;
  labelKey: string;
}

export interface PermissionGroup {
  group: string;
  labelKey: string;
  permissions: PermissionItem[];
}

export interface PermissionModule {
  module: string;
  labelKey: string;
  groups: PermissionGroup[];
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: 'Create' | 'Update' | 'Delete' | string;
  entityName: string;
  entityId: string | null;
  module: string | null;
  userId: string | null;
  userEmail: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  changedColumns: string[];
}

export interface UserListItem {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  isActive: boolean;
  invitationPending: boolean;
  lastSignInAt: string | null;
  createdAt: string;
  roles: RoleName[];
}

export interface UserDetails {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  preferredLanguage: string | null;
  isActive: boolean;
  emailConfirmed: boolean;
  invitationPending: boolean;
  mustChangePassword: boolean;
  isLockedOut: boolean;
  hasProfileImage: boolean;
  lastSignInAt: string | null;
  createdAt: string;
  deactivatedAt: string | null;
  version: number;
}

export interface InitialAssignment {
  roleId: string;
  branchId: string | null;
}

export interface CreatedUser {
  user: UserDetails;
  temporaryPassword: string | null;
}

export interface SessionItem {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export interface AssignmentItem {
  id: string;
  roleId: string;
  roleNameAr: string;
  roleNameEn: string;
  roleSystemKey: string | null;
  roleIsActive: boolean;
  scope: AccessLevel;
  scopeId: string | null;
  assignedAt: string;
}

export interface BranchAccess {
  branchId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  assignments: AssignmentItem[];
}

export interface UserAccess {
  userId: string;
  platform: AssignmentItem[];
  company: AssignmentItem[];
  branches: BranchAccess[];
}

export interface SecurityEventItem {
  id: string;
  type: string;
  occurredAt: string;
  actorUserId: string | null;
  actorName: string | null;
  targetUserId: string | null;
  targetName: string | null;
  targetEmail: string | null;
  scopeType: AccessLevel | null;
  scopeId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  details: Record<string, unknown> | null;
}

export interface BranchOption {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}
