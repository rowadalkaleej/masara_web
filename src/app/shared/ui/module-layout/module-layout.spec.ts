import { ApplicationRef, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, OrganizationWidePermissions, SpecialEducationScopeService } from '@core';
import { ModuleLayout, ModuleNavGroup } from './module-layout';

@Component({ template: 'the page <input />' })
class Page {}

const NAV: ModuleNavGroup[] = [
  { links: [{ labelKey: 'list', route: '/students', exact: true }] },
  {
    labelKey: 'more',
    links: [{ labelKey: 'erasure', route: '/students/erasure', anyOf: ['erase'] }],
  },
  { links: [{ labelKey: 'history', route: '/students/history', organizationWide: ['audit'] }] },
];

describe('ModuleLayout', () => {
  /** Whether the API has said that they hold `audit` in the whole organization. */
  const isKnown = signal(false);
  beforeEach(() => isKnown.set(false));

  async function open(permissions: string[]): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            {
              path: 'students',
              component: ModuleLayout,
              data: { nav: NAV, titleKey: 'students' },
              children: [{ path: '', component: Page }],
            },
          ],
          withComponentInputBinding(),
        ),
        {
          provide: AuthService,
          useValue: {
            hasBothPortals: () => false,
            hasPermission: (p: string[]) => p.every((code) => permissions.includes(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => permissions.includes(code)),
          },
        },
        { provide: SpecialEducationScopeService, useValue: { isSupervisor: () => false } },
        { provide: OrganizationWidePermissions, useValue: { has: () => isKnown() } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/students');
    harness.detectChanges();
    return harness.fixture.nativeElement as HTMLElement;
  }

  it('shows the menu of the module beside its page', async () => {
    const el = await open(['erase']);
    expect([...el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/students',
      '/students/erasure',
    ]);
    expect(el.textContent).toContain('the page');
  });

  it('keeps the page and what was typed in it when the menu gets a link later', async () => {
    const el = await open(['audit']);
    expect(el.querySelector('nav')).toBeNull();
    const field = el.querySelector('input')!;
    field.value = 'half a word';
    isKnown.set(true);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(el.querySelectorAll('nav a')).toHaveLength(2);
    expect(el.querySelector('input')).toBe(field);
    expect(field.value).toBe('half a word');
  });

  it('shows only the page when the menu would hold one link', async () => {
    const el = await open([]);
    expect(el.querySelector('nav')).toBeNull();
    // Nor the button that opens it on a phone.
    expect(el.querySelector('button')).toBeNull();
    expect(el.textContent).toContain('the page');
  });
});
