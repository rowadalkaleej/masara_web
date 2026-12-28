import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { BranchContextService } from '../branch/branch-context.service';
import { AuthService } from './auth.service';
import { linkedBranchGuard } from './linked-branch.guard';

@Component({ template: '' })
class Page {}

describe('linkedBranchGuard', () => {
  const active = signal('ruh');
  const branches = signal<{ id: string }[]>([]);
  const loadAccess = vi.fn<() => Promise<void>>();
  const switchBranch = vi.fn<(id: string) => Promise<boolean>>();
  let router: Router;

  beforeEach(() => {
    active.set('ruh');
    branches.set([{ id: 'ruh' }, { id: 'jed' }]);
    loadAccess.mockReset().mockResolvedValue();
    switchBranch.mockReset().mockImplementation(async (id) => {
      active.set(id);
      return true;
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'list', canMatch: [linkedBranchGuard], component: Page },
          { path: 'forbidden', component: Page },
          { path: 'unavailable', component: Page },
        ]),
        { provide: AuthService, useValue: { switchBranch, loadAccess } },
        {
          provide: BranchContextService,
          useValue: { activeBranchId: active, branches },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('makes the branch of the link active, and takes it out of the address, but no filter', async () => {
    await router.navigateByUrl('/list?inBranch=jed&branchId=ruh');
    expect(switchBranch).toHaveBeenCalledExactlyOnceWith('jed');
    expect(router.url).toBe('/list?branchId=ruh');
  });

  it.each(['/list', '/list?inBranch=ruh'])('switches nothing for %s', async (url) => {
    await router.navigateByUrl(url);
    expect(switchBranch).not.toHaveBeenCalled();
    expect(router.url).toBe('/list');
  });

  it('knows a branch that was added after they signed in', async () => {
    loadAccess.mockImplementation(async () => branches.update((all) => [...all, { id: 'new' }]));
    await router.navigateByUrl('/list?inBranch=new');
    expect(switchBranch).toHaveBeenCalledExactlyOnceWith('new');
    expect(router.url).toBe('/list');
  });

  it('opens nothing of a branch that is not theirs', async () => {
    await router.navigateByUrl('/list?inBranch=dmm');
    expect(switchBranch).not.toHaveBeenCalled();
    expect(router.url).toBe('/forbidden');
  });

  it('keeps the address to try again when the branch cannot be opened', async () => {
    switchBranch.mockRejectedValue(new Error('503'));
    await router.navigateByUrl('/list?inBranch=jed');
    expect(router.url.startsWith('/unavailable?')).toBe(true);
    expect(router.parseUrl(router.url).queryParams).toEqual({ returnUrl: '/list?inBranch=jed' });
  });
});
