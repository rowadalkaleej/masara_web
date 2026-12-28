import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, computed, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  MyBranch,
  NotificationService,
  Portal,
  PortalSwitch,
  branchAvailableGuard,
} from '@core';
import { PortalSwitcher } from './portal-switcher';

const portal = signal<Portal | null>(null);
const portals = signal<Portal[]>([]);
const branches = signal<MyBranch[]>([]);
const permissions = signal<ReadonlySet<string>>(new Set());
let homesBuilt: (Portal | null)[] = [];

@Component({ selector: 'app-test-home', template: '' })
class Home {
  constructor() {
    homesBuilt.push(inject(AuthService).portal());
  }
}

@Component({ template: '' })
class Page {}

/** The switch above the page, as in the shell. */
@Component({
  imports: [PortalSwitcher, RouterOutlet],
  template: '<app-portal-switcher /><router-outlet />',
})
class Frame {}

describe('PortalSwitcher', () => {
  const error = vi.fn();
  const switchPortal = vi.fn<(portal: Portal) => Promise<PortalSwitch>>();
  let router: Router;
  let host: HTMLElement;

  /** The Guardian portal always has something to show; the Staff portal has `staff` permissions. */
  async function open(url: string, active: Portal, staff = ['x']): Promise<void> {
    portal.set(active);
    permissions.set(new Set(active === 'guardian' ? ['my'] : staff));
    switchPortal.mockImplementation(async (to) => {
      portal.set(to);
      permissions.set(new Set(to === 'guardian' ? ['my'] : staff));
      return 'switched';
    });
    const fixture = TestBed.createComponent(Frame);
    host = fixture.nativeElement as HTMLElement;
    await router.navigateByUrl(url);
    await fixture.whenStable();
  }

  const button = () => host.querySelector<HTMLButtonElement>('app-portal-switcher button');
  const items = () => [
    ...TestBed.inject(OverlayContainer)
      .getContainerElement()
      .querySelectorAll<HTMLButtonElement>('[role=menuitem]'),
  ];
  async function choose(name: string): Promise<void> {
    button()!.click();
    await settle();
    items()
      .find((item) => item.textContent?.includes(name))!
      .click();
    await settle();
  }
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

  beforeEach(() => {
    homesBuilt = [];
    error.mockReset();
    switchPortal.mockReset();
    portals.set(['staff', 'guardian']);
    branches.set([]);
    TestBed.configureTestingModule({
      imports: [
        MatIconTestingModule,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              layout: {
                switchPortal: 'Switch portal',
                portals: { staff: 'Staff portal', guardian: 'Guardian portal' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([
          {
            path: '',
            canActivateChild: [branchAvailableGuard],
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'home' },
              { path: 'home', component: Home },
              { path: 'students', component: Page },
              { path: 'no-branch', component: Page },
              { path: 'unavailable', component: Page },
              { path: 'auth/guardian-portal-closed', component: Page },
            ],
          },
        ]),
        {
          provide: AuthService,
          useValue: {
            portal,
            portals,
            hasBothPortals: computed(() => portals().length > 1),
            permissions,
            user: () => ({ mustChangePassword: false }),
            switchPortal,
          },
        },
        { provide: BranchContextService, useValue: { branches } },
        { provide: NotificationService, useValue: { error } },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('is shown only to someone who has both portals', async () => {
    portals.set(['staff']);
    await open('/students', 'staff');
    expect(button()).toBeNull();
    portals.set(['staff', 'guardian']);
    await settle();
    expect(button()).not.toBeNull();
  });

  it('names the current portal and marks it in the menu', async () => {
    await open('/students', 'staff');
    expect(button()!.textContent).toContain('Staff portal');
    expect(button()!.getAttribute('aria-label')).toBe('Staff portal, Switch portal');
    expect(button()!.getAttribute('aria-haspopup')).toBe('menu');
    button()!.click();
    await settle();
    expect(items().map((i) => [i.textContent?.trim(), i.getAttribute('aria-current')])).toEqual([
      ['Staff portal', 'true'],
      ['Guardian portal', null],
    ]);
  });

  it('opens the home page of the other portal', async () => {
    await open('/students', 'staff');
    await choose('Guardian portal');
    expect(switchPortal).toHaveBeenCalledWith('guardian');
    expect(router.url).toBe('/home');
    expect(homesBuilt).toEqual(['guardian']);
  });

  it('rebuilds a home page that is already open', async () => {
    await open('/home', 'staff');
    await choose('Guardian portal');
    expect(router.url).toBe('/home');
    expect(homesBuilt).toEqual(['staff', 'guardian']);
  });

  it('stays on the page when the current portal is chosen', async () => {
    await open('/students', 'staff');
    await choose('Staff portal');
    expect(router.url).toBe('/students');
    expect(error).not.toHaveBeenCalled();
  });

  it('says so and stays when the switch fails', async () => {
    await open('/students', 'staff');
    switchPortal.mockImplementation(async () => 'failed');
    await choose('Guardian portal');
    expect(error).toHaveBeenCalledWith('errors.unavailable');
    expect(router.url).toBe('/students');
  });

  it('opens the page that says so when the Guardian portal is closed', async () => {
    await open('/students', 'staff');
    switchPortal.mockImplementation(async () => 'closed');
    await choose('Guardian portal');
    expect(router.url).toBe('/auth/guardian-portal-closed');
    expect(error).not.toHaveBeenCalled();
  });

  it('says nothing about a switch that a later choice replaced', async () => {
    await open('/students', 'staff');
    let answer!: (result: PortalSwitch) => void;
    switchPortal.mockImplementation((to) =>
      to === 'staff' ? Promise.resolve('switched') : new Promise((resolve) => (answer = resolve)),
    );
    await choose('Guardian portal');
    await choose('Staff portal');
    answer('dropped');
    await settle();
    expect(error).not.toHaveBeenCalled();
    expect(router.url).toBe('/students');
  });

  it('says nothing when the user left or the session ended meanwhile', async () => {
    await open('/students', 'staff');
    switchPortal.mockImplementation(async () => 'dropped');
    await choose('Guardian portal');
    expect(error).not.toHaveBeenCalled();
  });

  it('leads out of the "no branch" page of the Staff portal, and back to it', async () => {
    await open('/home', 'staff', []);
    expect(router.url).toBe('/no-branch');
    expect(button()).not.toBeNull();
    await choose('Guardian portal');
    expect(router.url).toBe('/home');
    expect(homesBuilt).toEqual(['guardian']);
    await choose('Staff portal');
    expect(router.url).toBe('/no-branch');
  });
});
