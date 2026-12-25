import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, NAV_ITEMS, NavItem, Portal, SpecialEducationScopeService } from '@core';
import { Sidebar } from './sidebar';

describe('Sidebar', () => {
  function setUp(
    items: NavItem[],
    permissions: string[],
    supervisor = false,
    portals: Portal[] = [],
  ) {
    const portal = signal<Portal | null>(portals[0] ?? null);
    TestBed.configureTestingModule({
      imports: [
        Sidebar,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: NAV_ITEMS, multi: true, useValue: items },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            portal,
            hasBothPortals: () => portals.length > 1,
            permissions: () => permissions,
            hasPermission: (p: string[]) => p.every((code) => permissions.includes(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => permissions.includes(code)),
          },
        },
        {
          provide: SpecialEducationScopeService,
          useValue: {
            isSupervisor: () => supervisor,
            refresh: () => Promise.resolve(),
            ensure: () => Promise.resolve(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Sidebar);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      portal,
      links: () => [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    };
  }

  it('shows an item with a visibility rule only while the rule holds', () => {
    const visible = signal(false);
    const { fixture, links } = setUp(
      [
        { labelKey: 'a', route: '/a' },
        { labelKey: 'b', route: '/b', visible: () => visible },
      ],
      [],
    );
    expect(links()).toEqual(['/a']);

    visible.set(true);
    fixture.detectChanges();
    expect(links()).toEqual(['/a', '/b']);
  });

  it('still requires the permissions of an item whose visibility rule holds', () => {
    const { links } = setUp(
      [{ labelKey: 'b', route: '/b', permissions: ['p'], visible: () => signal(true) }],
      [],
    );
    expect(links()).toEqual([]);
  });

  it('hides an item from a Supervisor while its visibility rule does not hold', () => {
    const visible = signal(false);
    const { fixture, links } = setUp(
      [{ labelKey: 'b', route: '/b', supervisors: true, visible: () => visible }],
      [],
      true,
    );
    expect(links()).toEqual([]);

    visible.set(true);
    fixture.detectChanges();
    expect(links()).toEqual(['/b']);
  });

  const mixed: NavItem[] = [
    { labelKey: 'home', route: '/home' },
    { labelKey: 'staff', route: '/staff', permissions: ['p'], portal: 'staff' },
    { labelKey: 'supervisors', route: '/supervisors', supervisors: true, portal: 'staff' },
    { labelKey: 'guardian', route: '/guardian', permissions: ['p'], portal: 'guardian' },
  ];

  it('shows someone with both portals the items of the active one, and follows a switch', () => {
    const { fixture, links, portal } = setUp(mixed, ['p'], true, ['staff', 'guardian']);
    expect(links()).toEqual(['/home', '/staff', '/supervisors']);

    portal.set('guardian');
    fixture.detectChanges();
    expect(links()).toEqual(['/home', '/guardian']);
  });

  it.each<[string, Portal[]]>([
    ['one portal', ['staff']],
    ['no known portal', []],
  ])('shows someone with %s what their permissions allow, as before', (_, portals) => {
    const { links } = setUp(mixed, ['p'], true, portals);
    expect(links()).toEqual(['/home', '/staff', '/supervisors', '/guardian']);
  });
});
