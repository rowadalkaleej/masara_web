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
  const switchBranch = vi.fn<(id: string) => Promise<boolean>>();
  let router: Router;

  beforeEach(() => {
    active.set('ruh');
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
        { provide: AuthService, useValue: { switchBranch } },
        {
          provide: BranchContextService,
          useValue: { activeBranchId: active, branches: () => [{ id: 'ruh' }, { id: 'jed' }] },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('makes the branch of the link active, and takes it out of the address', async () => {
    await router.navigateByUrl('/list?branchId=jed&page=2');
    expect(switchBranch).toHaveBeenCalledExactlyOnceWith('jed');
    expect(router.url).toBe('/list?page=2');
  });

  it.each(['/list', '/list?branchId=ruh'])('switches nothing for %s', async (url) => {
    await router.navigateByUrl(url);
    expect(switchBranch).not.toHaveBeenCalled();
    expect(router.url).toBe('/list');
  });

  it('opens nothing of a branch that is not theirs', async () => {
    await router.navigateByUrl('/list?branchId=dmm');
    expect(switchBranch).not.toHaveBeenCalled();
    expect(router.url).toBe('/forbidden');
  });

  it('keeps the address to try again when the branch cannot be opened', async () => {
    switchBranch.mockRejectedValue(new Error('503'));
    await router.navigateByUrl('/list?branchId=jed');
    expect(router.url.startsWith('/unavailable?')).toBe(true);
    expect(router.parseUrl(router.url).queryParams).toEqual({ returnUrl: '/list?branchId=jed' });
  });
});
