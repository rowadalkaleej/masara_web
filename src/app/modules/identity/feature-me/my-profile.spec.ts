import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, AuthUser, BranchContextService, MyBranch, Portal, provideTheme } from '@core';
import { expectFocusNotNowOn, expectFocusOn } from '@shared/testing';
import { of, throwError } from 'rxjs';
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

describe('what somebody changes of their own', () => {
  async function open() {
    const sara: AuthUser = {
      id: 'u1',
      fullName: 'سارة',
      fullNameEn: 'Sara',
      email: 'sara@example.test',
      phoneNumber: null,
      preferredLanguage: 'ar',
      hasProfileImage: true,
      mustChangePassword: false,
    };
    const user = signal(sara);
    const updateMe = vi.fn((sent: Partial<AuthUser>) => of({ ...sara, ...sent }));
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: IdentityApi,
          useValue: {
            myBranches: () => of([]),
            myImage: () => throwError(() => ({ status: 404 })),
            removeMyImage: () => of({ ...sara, hasProfileImage: false }),
            updateMe,
          },
        },
        {
          provide: AuthService,
          useValue: {
            user,
            updateUser: (u: AuthUser) => user.set(u),
            isGuardian: signal(false),
            portal: signal(null),
            hasBothPortals: signal(false),
          },
        },
        { provide: BranchContextService, useValue: { branches: signal([]) } },
      ],
    });
    const fixture = TestBed.createComponent(MyProfile);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const press = async (text: string) => {
      const button = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(text))!;
      button.focus();
      button.click();
      await fixture.whenStable();
      return button;
    };
    return { el, press, updateMe, settle: () => fixture.whenStable() };
  }

  it('gives the focus to "Upload" once the picture is removed', async () => {
    const { press } = await open();
    expect((await press('identity.me.removeImage')).isConnected).toBe(false);
    expectFocusOn('identity.me.uploadImage');
  });

  it('leaves the focus on "Save", which then has nothing to save', async () => {
    const { el, press, settle } = await open();
    const name = el.querySelector<HTMLInputElement>('#fullName')!;
    name.value = 'سارة أحمد';
    name.dispatchEvent(new Event('input'));
    await settle();
    await press('common.save');
    expect(name.value).toBe('سارة أحمد');
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });

  it('starts with the English name of the session, and keeps it when only the phone is changed', async () => {
    const { el, press, settle, updateMe } = await open();
    expect(el.querySelector<HTMLInputElement>('#fullNameEn')!.value).toBe('Sara');
    const phone = el.querySelector<HTMLInputElement>('#phoneNumber')!;
    phone.value = '0555555555';
    phone.dispatchEvent(new Event('input'));
    await settle();
    await press('common.save');
    expect(updateMe).toHaveBeenCalledWith({
      fullName: 'سارة',
      fullNameEn: 'Sara',
      phoneNumber: '0555555555',
      preferredLanguage: 'ar',
    });
  });
});
