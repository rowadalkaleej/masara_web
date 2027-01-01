import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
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

/** The branches a page was made in, in order. */
let madeIn: (string | null)[] = [];

@Component({ template: '' })
class Page {
  constructor() {
    madeIn.push(inject(BranchContextService).activeBranchId());
  }
}

/** The switcher above the page, as in the shell. */
@Component({
  imports: [BranchSwitcher, RouterOutlet],
  template: '<app-branch-switcher /><router-outlet />',
})
class Frame {}

describe('BranchSwitcher, choosing another branch', () => {
  const branches = [branch('ruh', 'teacher'), branch('jed', 'teacher')];
  const active = signal('ruh');
  const switchBranch = vi.fn<(id: string) => Promise<boolean>>();
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
  let router: Router;
  let host: HTMLElement;

  beforeEach(() => {
    madeIn = [];
    active.set('ruh');
    switchBranch.mockReset().mockImplementation(async (id) => {
      active.set(id);
      return true;
    });
    TestBed.configureTestingModule({
      imports: [
        MatIconTestingModule,
        TranslocoTestingModule.forRoot({
          langs: { en: { layout: { switchBranch: 'Switch branch' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: 'home' },
          { path: 'home', component: Page },
          { path: 'students', component: Page },
          { path: 'unavailable', children: [] },
        ]),
        { provide: AuthService, useValue: { hasBothPortals: signal(false), switchBranch } },
        { provide: LanguageService, useValue: { code: signal('en') } },
        {
          provide: BranchContextService,
          useValue: {
            branches: signal(branches),
            activeBranch: () => branches.find((b) => b.id === active()),
            activeBranchId: active,
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  async function choose(name: string, on: string): Promise<void> {
    const fixture = TestBed.createComponent(Frame);
    host = fixture.nativeElement as HTMLElement;
    await router.navigateByUrl(on);
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('app-branch-switcher button')!.click();
    await settle();
    const items = TestBed.inject(OverlayContainer)
      .getContainerElement()
      .querySelectorAll<HTMLButtonElement>('[role=menuitem]');
    [...items].find((item) => item.textContent?.includes(name))!.click();
    await settle();
  }

  it.each(['/home', '/students?page=2&status=active'])(
    'makes %s anew in that branch, at the same address',
    async (url) => {
      await choose('jed', url);
      expect(madeIn[0]).toBe('ruh');
      expect(madeIn.at(-1)).toBe('jed');
      expect(router.url).toBe(url);
      const button = host.querySelector('app-branch-switcher button')!;
      expect(button.getAttribute('aria-label')).toBe('jed, Switch branch');
    },
  );

  it('has each role of a branch as an element of its own', async () => {
    const role = (nameEn: string) => ({ id: nameEn, nameAr: nameEn, nameEn, systemKey: null });
    branches[1].roles = [role('معلم'), role('Supervisor')];
    await choose('jed', '/home');
    const roles = [...document.querySelectorAll('.roles')].at(-1)!;
    expect(roles.textContent).toBe('معلم, Supervisor');
    expect([...roles.querySelectorAll('bdi')].map((name) => name.textContent)).toEqual([
      'معلم',
      'Supervisor',
    ]);
  });

  it('leaves the page alone when the switch did not happen', async () => {
    switchBranch.mockResolvedValue(false);
    await choose('jed', '/home');
    expect(madeIn).toEqual(['ruh']);
  });
});
