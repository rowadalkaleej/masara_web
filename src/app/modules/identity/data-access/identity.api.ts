import { PersonProfile } from '@shared';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, AuthUser, MyBranch, silentErrors } from '@core';
import { Observable, map } from 'rxjs';
import {
  AccessLevel,
  AuditEntry,
  BranchOption,
  CreatedUser,
  GivenRole,
  InitialAssignment,
  Page,
  PermissionModule,
  RoleDetails,
  RoleListItem,
  SecurityEventItem,
  SessionItem,
  UserAccess,
  UserDetails,
  UserListItem,
  GuardianPortalNotice,
  WaitingAppointment,
} from './models';

export interface ListQuery {
  page: number;
  pageSize: number;
  sort?: string;
  search?: string;
}

export interface RoleListQuery extends ListQuery {
  level?: AccessLevel | null;
  status?: 'active' | 'inactive' | null;
}

export interface UserListQuery extends ListQuery {
  status?: 'active' | 'inactive' | null;
  roleId?: string | null;
  branchId?: string | null;
}

export interface SecurityEventQuery {
  page: number;
  pageSize: number;
  type?: string | null;
  userId?: string | null;
  branchId?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface RoleInput {
  nameAr: string;
  nameEn: string;
  description: string | null;
  level?: AccessLevel;
  permissions?: string[];
}

export interface UserInput {
  fullName: string;
  email: string;
  phoneNumber: string | null;
  preferredLanguage: string | null;
  /** Omitted: the shared profile fields stay as they are. */
  profile?: PersonProfile;
}

/** An entry of a list that is named in both languages. */
interface ListName {
  id: string;
  nameAr: string;
  nameEn: string;
}

/** HTTP calls of the Identity module (`/api/v1/identity/...` and `/api/v1/audit`). */
@Injectable({ providedIn: 'root' })
export class IdentityApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  private readonly base = `${this.root}/identity`;

  /** A failure raises no toast: the page that asks says the same without it. */
  guardianPortalNotice(): Observable<GuardianPortalNotice> {
    return this.http.get<GuardianPortalNotice>(
      `${this.root}/configuration/guardian-portal/notice`,
      { context: silentErrors() },
    );
  }

  // Roles and permissions (W2)
  roles(query: RoleListQuery): Observable<Page<RoleListItem>> {
    return this.http.get<Page<RoleListItem>>(`${this.base}/roles`, { params: toParams(query) });
  }

  role(id: string): Observable<RoleDetails> {
    return this.http.get<RoleDetails>(`${this.base}/roles/${id}`);
  }

  createRole(input: RoleInput): Observable<RoleDetails> {
    return this.http.post<RoleDetails>(`${this.base}/roles`, input);
  }

  updateRole(id: string, input: RoleInput, version: number): Observable<RoleDetails> {
    return this.http.put<RoleDetails>(`${this.base}/roles/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  replacePermissions(id: string, permissions: string[], version: number): Observable<RoleDetails> {
    return this.http.put<RoleDetails>(
      `${this.base}/roles/${id}/permissions`,
      { permissions },
      { headers: ifMatch(version) },
    );
  }

  setRoleActive(id: string, active: boolean): Observable<void> {
    return this.http.post<void>(
      `${this.base}/roles/${id}/${active ? 'activate' : 'deactivate'}`,
      null,
    );
  }

  /** Nationalities and education levels by their ids, inactive ones too. The Students module keeps these lists, and any signed-in user may read them. */
  listNames(ids: readonly string[]): Observable<ListName[]> {
    return this.http.get<ListName[]>(`${this.root}/students/lists/names`, {
      params: { ids },
      context: silentErrors(),
    });
  }

  roleHistory(id: string, page: number, pageSize: number): Observable<Page<AuditEntry>> {
    return this.http.get<Page<AuditEntry>>(`${this.base}/roles/${id}/history`, {
      params: toParams({ page, pageSize }),
    });
  }

  permissionCatalog(): Observable<PermissionModule[]> {
    return this.http
      .get<{ modules: PermissionModule[] }>(`${this.base}/permissions`)
      .pipe(map((r) => r.modules));
  }

  // Users (W4)
  users(query: UserListQuery): Observable<Page<UserListItem>> {
    return this.http.get<Page<UserListItem>>(`${this.base}/users`, { params: toParams(query) });
  }

  user(id: string): Observable<UserDetails> {
    return this.http.get<UserDetails>(`${this.base}/users/${id}`);
  }

  createUser(
    input: UserInput & { assignments: InitialAssignment[]; sendInvitation: boolean },
  ): Observable<CreatedUser> {
    return this.http.post<CreatedUser>(`${this.base}/users`, input);
  }

  updateUser(id: string, input: UserInput, version: number): Observable<UserDetails> {
    return this.http.put<UserDetails>(`${this.base}/users/${id}`, input, {
      headers: ifMatch(version),
    });
  }

  setUserActive(id: string, active: boolean): Observable<void> {
    return this.http.post<void>(
      `${this.base}/users/${id}/${active ? 'activate' : 'deactivate'}`,
      null,
    );
  }

  resendInvitation(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/users/${id}/resend-invitation`, null);
  }

  resetUserPassword(
    id: string,
    sendLink: boolean,
  ): Observable<{ temporaryPassword: string | null }> {
    return this.http.post<{ temporaryPassword: string | null }>(
      `${this.base}/users/${id}/reset-password`,
      { sendLink },
    );
  }

  userSessions(id: string): Observable<SessionItem[]> {
    return this.http.get<SessionItem[]>(`${this.base}/users/${id}/sessions`);
  }

  revokeUserSession(id: string, sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/users/${id}/sessions/${sessionId}`);
  }

  revokeUserAccess(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/users/${id}/revoke-access`, null);
  }

  userHistory(id: string, page: number, pageSize: number): Observable<Page<AuditEntry>> {
    return this.http.get<Page<AuditEntry>>(`${this.base}/users/${id}/history`, {
      params: toParams({ page, pageSize }),
    });
  }

  userAccess(id: string): Observable<UserAccess> {
    return this.http.get<UserAccess>(`${this.base}/users/${id}/access`);
  }

  assignRole(userId: string, roleId: string, branchId: string | null): Observable<GivenRole> {
    return this.http.post<GivenRole>(`${this.base}/users/${userId}/access`, {
      roleId,
      branchId,
    });
  }

  unassignRole(userId: string, assignmentId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/users/${userId}/access/${assignmentId}`);
  }

  withdrawAppointment(userId: string, appointmentId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/users/${userId}/supervisor-appointments/${appointmentId}`,
    );
  }

  /** Those in the branches where the caller is Branch Manager. */
  appointmentsToDecide(): Observable<WaitingAppointment[]> {
    return this.http.get<WaitingAppointment[]>(`${this.base}/supervisor-appointments`);
  }

  approveAppointment(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/supervisor-appointments/${id}/approve`, null);
  }

  declineAppointment(id: string, reason: string): Observable<void> {
    return this.http.post<void>(`${this.base}/supervisor-appointments/${id}/decline`, { reason });
  }

  // Branches the caller may pick from (filters, assignments)
  branches(): Observable<BranchOption[]> {
    return this.http
      .get<Page<BranchOption>>(`${this.root}/organization/branches`, {
        params: toParams({ page: 1, pageSize: 100 }),
      })
      .pipe(map((p) => p.items));
  }

  // Self-service (W5)
  updateMe(
    input: Omit<UserInput, 'email' | 'profile'> & { fullNameEn: string | null },
  ): Observable<AuthUser> {
    return this.http.put<AuthUser>(`${this.base}/me`, input);
  }

  myImage(): Observable<Blob> {
    return this.http.get(`${this.base}/me/image`, {
      responseType: 'blob',
      context: silentErrors(),
    });
  }

  setMyImage(file: File): Observable<AuthUser> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<AuthUser>(`${this.base}/me/image`, form);
  }

  removeMyImage(): Observable<AuthUser> {
    return this.http.delete<AuthUser>(`${this.base}/me/image`);
  }

  myBranches(): Observable<MyBranch[]> {
    return this.http.get<MyBranch[]>(`${this.base}/me/branches`);
  }

  mySessions(): Observable<SessionItem[]> {
    return this.http.get<SessionItem[]>(`${this.base}/me/sessions`);
  }

  revokeMySession(sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/me/sessions/${sessionId}`);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/auth/change-password`, {
      currentPassword,
      newPassword,
    });
  }

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/auth/forgot-password`, { email });
  }

  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/auth/reset-password`, { token, newPassword });
  }

  // Security activity (W6)
  securityEvents(query: SecurityEventQuery): Observable<Page<SecurityEventItem>> {
    return this.http.get<Page<SecurityEventItem>>(`${this.base}/security-events`, {
      params: toParams(query),
    });
  }

  securityEventTypes(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/security-events/types`);
  }
}

function ifMatch(version: number): Record<string, string> {
  return { 'If-Match': `"${version}"` };
}

function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}
