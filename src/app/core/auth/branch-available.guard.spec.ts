import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { BranchContextService, MyBranch } from '../branch/branch-context.service';
import { branchAvailableGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('branchAvailableGuard', () => {
  const branches = signal<MyBranch[]>([]);
  const permissions = signal(new Set<string>());

  beforeEach(() => {
    branches.set([]);
    permissions.set(new Set());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: () => ({ mustChangePassword: false }), permissions },
        },
        { provide: BranchContextService, useValue: { branches } },
      ],
    });
  });

  const run = (url: string) =>
    TestBed.runInInjectionContext(() =>
      branchAvailableGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  const path = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  it('sends a user with no branch and no organization-wide role to the "no branch" page', () => {
    expect(path(run('/organization'))).toBe('/no-branch');
    expect(run('/no-branch')).toBe(true);
    expect(run('/me')).toBe(true);
  });

  it('lets a organization-wide user without branches work, and sends a user with access home', () => {
    permissions.set(new Set(['organization.branches.view']));
    expect(run('/organization')).toBe(true);
    expect(path(run('/no-branch'))).toBe('/');

    permissions.set(new Set());
    branches.set([{ id: 'b', code: 'RUH', nameAr: 'ر', nameEn: 'R', isActive: true, roles: [] }]);
    expect(run('/organization')).toBe(true);
  });

  it('lets a guardian in whose children are in no active branch', () => {
    permissions.set(new Set(['students.my_children.view']));
    for (const url of ['/home', '/my-children', '/conversations', '/notifications']) {
      expect(run(url)).toBe(true);
    }
    expect(path(run('/no-branch'))).toBe('/');
  });
});
