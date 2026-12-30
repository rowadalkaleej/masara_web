import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, SpecialEducationScopeService } from '@core';
import { ModuleLayout, ModuleNavGroup } from './module-layout';

@Component({ template: 'the page' })
class Page {}

const NAV: ModuleNavGroup[] = [
  { links: [{ labelKey: 'list', route: '/students', exact: true }] },
  {
    labelKey: 'more',
    links: [{ labelKey: 'erasure', route: '/students/erasure', anyOf: ['erase'] }],
  },
];

describe('ModuleLayout', () => {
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

  it('shows only the page when the menu would hold one link', async () => {
    const el = await open([]);
    expect(el.querySelector('nav')).toBeNull();
    // Nor the button that opens it on a phone.
    expect(el.querySelector('button')).toBeNull();
    expect(el.textContent).toContain('the page');
  });
});
