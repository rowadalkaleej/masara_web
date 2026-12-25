import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService, MyBranch, Portal, provideTheme } from '@core';
import { of } from 'rxjs';
import { IdentityApi } from '../data-access/identity.api';
import { MyProfile } from './my-profile';

const riyadh: MyBranch = {
  id: 'ruh',
  code: 'RUH',
  nameAr: 'Riyadh',
  nameEn: 'Riyadh',
  isActive: true,
  roles: [{ id: 'r1', nameAr: 'Parent', nameEn: 'Parent', systemKey: 'parent' }],
};

describe('MyProfile branches', () => {
  /** `ofPortal`: what someone with both portals has in the active one. */
  function open(
    isGuardian: boolean,
    branches: MyBranch[],
    portal: Portal | null = null,
    ofPortal?: MyBranch[],
  ) {
    TestBed.configureTestingModule({
      imports: [
        MyProfile,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: IdentityApi, useValue: { myBranches: () => of(branches) } },
        {
          provide: AuthService,
          useValue: {
            user: () => null,
            isGuardian: signal(isGuardian),
            portal: signal(portal),
            hasBothPortals: signal(!!ofPortal),
          },
        },
        { provide: BranchContextService, useValue: { branches: signal(ofPortal ?? []) } },
      ],
    });
    const fixture = TestBed.createComponent(MyProfile);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      text: el.textContent!,
      items: [...el.querySelectorAll('.branches li')].map((li) => li.textContent),
    };
  }

  it('leaves the card out for a guardian whose children are in no active branch', () => {
    const { text } = open(true, []);
    expect(text).toContain('identity.me.title');
    expect(text).not.toContain('identity.me.branches');
    expect(text).not.toContain('identity.me.noBranches');
  });

  it('tells anybody else without branches that they work at organization level', () => {
    const { text } = open(false, []);
    expect(text).toContain('identity.me.branches');
    expect(text).toContain('identity.me.noBranches');
  });

  it('lists the branches of a guardian who has some', () => {
    const { text, items } = open(true, [riyadh]);
    expect(text).toContain('identity.me.branches');
    expect(text).not.toContain('identity.me.noBranches');
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('Riyadh');
    expect(items[0]).toContain('Parent');
  });

  it.each<[string, boolean, Portal]>([
    ['a guardian', true, 'guardian'],
    ['staff', false, 'staff'],
  ])('decides the same for someone who is only %s when the portal is known', (_, is, portal) => {
    expect(open(is, [], portal).text.includes('identity.me.branches')).toBe(portal === 'staff');
  });

  it('shows the card to a guardian who is staff at organization level, in the Staff portal', () => {
    const { text, items } = open(true, [riyadh], 'staff', []);
    expect(text).toContain('identity.me.noBranches');
    expect(items).toEqual([]);
  });

  it('leaves it out in their Guardian portal without branches, though they have some as staff', () => {
    expect(open(true, [riyadh], 'guardian', []).text).not.toContain('identity.me.branches');
  });
});
