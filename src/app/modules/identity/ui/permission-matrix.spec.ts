import { PermissionItem } from '../data-access/models';
import { lockReason } from './permission-matrix';

const item = (code: string, minimumLevel: PermissionItem['minimumLevel']): PermissionItem => ({
  code,
  minimumLevel,
  labelKey: `permissions.${code}`,
});

describe('lockReason', () => {
  const holdsAll = () => true;

  it('allows a branch permission on a branch role', () => {
    expect(lockReason(item('identity.users.view', 'branch'), 'branch', holdsAll, true)).toBeNull();
  });

  it('locks a platform permission on a branch role', () => {
    expect(lockReason(item('identity.roles.manage', 'platform'), 'branch', holdsAll, true)).toBe(
      'identity.matrix.aboveLevel',
    );
    expect(
      lockReason(item('identity.roles.manage', 'platform'), 'platform', holdsAll, true),
    ).toBeNull();
  });

  it('locks what only the Organization Administrator has, also for who holds it', () => {
    const decide = {
      ...item('students.erasure.decide', 'platform'),
      isOrganizationAdministratorOnly: true,
    };
    expect(lockReason(decide, 'platform', holdsAll, true)).toBe(
      'identity.matrix.organizationAdministratorOnly',
    );
  });

  it('locks what the editor does not hold, and everything on a read-only role', () => {
    const holdsNone = () => false;
    expect(lockReason(item('identity.users.view', 'branch'), 'branch', holdsNone, true)).toBe(
      'identity.matrix.notHeld',
    );
    expect(lockReason(item('identity.users.view', 'branch'), 'platform', holdsAll, false)).toBe(
      'identity.matrix.readOnly',
    );
  });
});
