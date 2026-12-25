import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '../config/app-config';
import { BranchContextService, MyBranch, isOnlyGuardian } from './branch-context.service';

const branch = (id: string, systemKeys: (string | null)[], isActive = true): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr: id,
  nameEn: id,
  isActive,
  roles: systemKeys.map((systemKey) => ({ id: `${systemKey}`, nameAr: '', nameEn: '', systemKey })),
});

describe('BranchContextService.load', () => {
  let context: BranchContextService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    context = TestBed.inject(BranchContextService);
  });

  afterEach(() => localStorage.clear());

  async function load(branches: MyBranch[], stored?: string): Promise<string | null> {
    if (stored) localStorage.setItem('masara.branch.u1', stored);
    const loaded = context.load('u1', 'staff');
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/identity/me/branches?portal=staff')
      .flush(branches);
    await loaded;
    return context.activeBranchId();
  }

  describe('for someone who is only a guardian', () => {
    it("makes their children's only branch active", async () => {
      expect(await load([branch('jed', ['parent'])])).toBe('jed');
    });

    it('makes no branch active when their children are in several', async () => {
      expect(await load([branch('ruh', ['parent']), branch('jed', ['parent'])])).toBeNull();
      expect(context.activeBranch()).toBeNull();
      expect(context.branches()).toHaveLength(2);
    });

    it('ignores a stored choice, even of one of those branches', async () => {
      const branches = [branch('ruh', ['parent']), branch('jed', ['parent'])];
      expect(await load(branches, 'jed')).toBeNull();
    });

    it('makes no branch active when there is none', async () => {
      expect(await load([], 'jed')).toBeNull();
    });

    it('lets go of the branch when a child joins another one', async () => {
      expect(await load([branch('ruh', ['parent'])])).toBe('ruh');
      expect(await load([branch('ruh', ['parent']), branch('jed', ['parent'])])).toBeNull();
    });
  });

  describe.each<[string, (string | null)[]]>([
    ['staff', ['teacher']],
    ['staff who are guardians too', ['parent', 'teacher']],
    ['someone with a role the organization made', [null]],
  ])('for %s', (_, roles) => {
    const closed = branch('dmm', roles, false);
    // The Parent role alone in one branch does not make them only a guardian.
    const ruh = branch('ruh', roles.includes('parent') ? ['parent'] : roles);
    const jed = branch('jed', roles);

    it('restores the stored choice', async () => {
      expect(await load([closed, ruh, jed], 'jed')).toBe('jed');
    });

    it('takes the first active branch without a choice, or with one they no longer have', async () => {
      expect(await load([closed, ruh, jed])).toBe('ruh');
      expect(await load([closed, ruh, jed], 'mkk')).toBe('ruh');
    });

    it('takes the first when none is active', async () => {
      expect(await load([closed, { ...jed, isActive: false }])).toBe('dmm');
    });
  });
});

describe('isOnlyGuardian', () => {
  it('needs the Parent role, and no other, in every branch', () => {
    expect(isOnlyGuardian([branch('ruh', ['parent']), branch('jed', ['parent'])])).toBe(true);
    expect(isOnlyGuardian([branch('ruh', ['parent']), branch('jed', ['parent', 'x'])])).toBe(false);
    expect(isOnlyGuardian([branch('ruh', ['parent']), branch('jed', [])])).toBe(false);
  });

  it('does not take someone without branches for a guardian', () => {
    expect(isOnlyGuardian([])).toBe(false);
  });
});
