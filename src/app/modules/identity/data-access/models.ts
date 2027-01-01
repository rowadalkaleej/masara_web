import { PersonProfile } from '@shared';
import { RoleName } from '@core';

export type AccessLevel = 'platform' | 'branch';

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
  /** No role can be given it: only the Organization Administrator has it. */
  isOrganizationAdministratorOnly?: boolean;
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

export type { AuditEntry } from '@shared';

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
  fullNameEn: string | null;
  employeeCode: string | null;
  jobTitle: string | null;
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
  profile: PersonProfile;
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
  branches: BranchAccess[];
  /** One for a branch at most. Its branch is among `branches` only when the user holds a role there too. */
  waitingAppointments: WaitingAppointment[];
}

/** `POST users/{id}/access`. With `isWaiting` the id is that of a waiting appointment. */
export interface GivenRole {
  id: string;
  isWaiting: boolean;
}

export interface AppointmentPerson {
  id: string;
  fullName: string;
  fullNameEn: string | null;
}

/** An appointment of a Supervisor that no Branch Manager of the branch has decided yet. */
export interface WaitingAppointment {
  id: string;
  user: AppointmentPerson;
  /** It is not approved while the account of the user is deactivated. */
  userIsActive: boolean;
  branch: BranchOption;
  branchHasManager: boolean;
  appointedBy: AppointmentPerson;
  appointedAt: string;
}

export interface SecurityEventItem {
  id: string;
  type: string;
  occurredAt: string;
  actorUserId: string | null;
  actorName: string | null;
  actorNameEn: string | null;
  targetUserId: string | null;
  targetName: string | null;
  targetNameEn: string | null;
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

/** What anyone is told about the Guardian portal, signed in or not. The notes are there only while it is closed. */
export interface GuardianPortalNotice {
  isClosed: boolean;
  noteAr: string | null;
  noteEn: string | null;
}
