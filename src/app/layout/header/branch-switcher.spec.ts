import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService, LanguageService, MyBranch } from '@core';
import { BranchSwitcher } from './branch-switcher';

const branch = (id: string, ...systemKeys: string[]): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: systemKeys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
});

describe('BranchSwitcher', () => {
  function isShown(...branches: MyBranch[]): boolean {
    return isShownWith(branches[0], ...branches);
  }

  function isShownWith(active: MyBranch | null, ...branches: MyBranch[]): boolean {
    TestBed.configureTestingModule({
      imports: [
        BranchSwitcher,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: AuthService, useValue: { hasBothPortals: signal(false) } },
        { provide: LanguageService, useValue: { code: signal('en') } },
        {
          provide: BranchContextService,
          useValue: {
            branches: signal(branches),
            activeBranch: signal(active),
            activeBranchId: signal(active?.id ?? null),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BranchSwitcher);
    fixture.detectChanges();
    return !!(fixture.nativeElement as HTMLElement).querySelector('button');
  }

  it('is not shown to a guardian, whose children may be in several branches', () => {
    expect(isShown(branch('dmm', 'parent'), branch('ruh', 'parent'))).toBe(false);
  });

  it('is not shown to a guardian with no active branch', () => {
    expect(isShownWith(null, branch('dmm', 'parent'), branch('ruh', 'parent'))).toBe(false);
  });

  it('is shown to staff of more than one branch', () => {
    expect(isShown(branch('dmm', 'teacher'), branch('ruh', 'teacher'))).toBe(true);
  });

  it('is shown to staff who are guardians too, so they can reach the branch they work in', () => {
    expect(isShown(branch('dmm', 'parent'), branch('ruh', 'parent', 'teacher'))).toBe(true);
  });

  it('is not shown to staff of one branch', () => {
    expect(isShown(branch('ruh', 'teacher'))).toBe(false);
  });
});
