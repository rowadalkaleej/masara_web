import { RoleListItem } from '../data-access/models';
import {
  HEAD_SUPERVISOR_ROLE_KEY,
  SUPERVISOR_ROLE_KEY,
  canRemoveAssignment,
  offeredInBranch,
  offeredRoles,
} from './assignment-options';

const role = (id: string, systemKey: string | null): RoleListItem => ({
  id,
  nameAr: id,
  nameEn: id,
  description: null,
  level: 'branch',
  isSystem: systemKey !== null,
  systemKey,
  isActive: true,
  userCount: 0,
  permissionCount: 0,
});

const roles = [
  role('teacher', 'teacher'),
  role('supervisor', SUPERVISOR_ROLE_KEY),
  role('custom', null),
];

const holding =
  (...codes: string[]) =>
  (code: string) =>
    codes.includes(code);

describe('assignment decisions', () => {
  const offered = (holds: (code: string) => boolean) => offeredRoles(roles, holds).map((r) => r.id);
  const removable = (holds: (code: string) => boolean) =>
    roles
      .filter((r) => canRemoveAssignment({ roleSystemKey: r.systemKey }, holds))
      .map((r) => r.id);

  it('lets an administrator give and remove every role', () => {
    const administrator = holding('identity.access.assign', 'identity.supervisors.appoint');
    expect(offered(administrator)).toEqual(['teacher', 'supervisor', 'custom']);
    expect(removable(administrator)).toEqual(['teacher', 'supervisor', 'custom']);
  });

  it('lets a Head Supervisor give and remove the Supervisor role only', () => {
    const headSupervisor = holding('identity.supervisors.appoint');
    expect(offered(headSupervisor)).toEqual(['supervisor']);
    expect(removable(headSupervisor)).toEqual(['supervisor']);
  });

  it('keeps the Supervisor role from a Branch Manager', () => {
    const branchManager = holding('identity.users.view', 'identity.access.assign');
    expect(offered(branchManager)).toEqual(['teacher', 'custom']);
    expect(removable(branchManager)).toEqual(['teacher', 'custom']);
  });

  it('offers no remove button to someone who may only view users', () => {
    expect(removable(holding('identity.users.view'))).toEqual([]);
  });

  it('offers an administrator who works in a branch the Head Supervisor role, and no other one for every branch', () => {
    const everyBranch = (id: string, key: string | null): RoleListItem => ({
      ...role(id, key),
      level: 'platform',
    });
    const all = [
      ...roles,
      everyBranch('head', HEAD_SUPERVISOR_ROLE_KEY),
      everyBranch('administrator', 'company_admin'),
      everyBranch('custom everywhere', null),
    ];
    const ids = (isAdministrator: boolean) =>
      offeredInBranch(all, isAdministrator).map((r) => r.id);
    expect(ids(true)).toEqual(['teacher', 'supervisor', 'custom', 'head']);
    expect(ids(false)).toEqual(['teacher', 'supervisor', 'custom']);
  });
});
