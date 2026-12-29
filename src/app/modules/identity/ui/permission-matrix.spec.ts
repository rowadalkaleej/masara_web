import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { PermissionItem } from '../data-access/models';
import { PermissionMatrix, lockReason } from './permission-matrix';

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

it('shows the name of a permission, without its code', () => {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: { permissions: { users: { view: 'View users' } } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [provideTheme()],
  });
  const fixture = TestBed.createComponent(PermissionMatrix);
  const inputs = {
    catalog: [
      {
        module: 'identity',
        labelKey: 'm',
        groups: [
          {
            group: 'users',
            labelKey: 'g',
            permissions: [
              {
                code: 'identity.users.view',
                minimumLevel: 'branch',
                labelKey: 'permissions.users.view',
              },
            ],
          },
        ],
      },
    ],
    level: 'branch',
    selected: new Set(),
    editable: true,
    editorPermissions: new Set(['identity.users.view']),
  };
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  expect(el.querySelector('.item label')!.textContent!.trim()).toBe('View users');
  expect(el.textContent).not.toContain('identity.users.view');
});
