import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { Portal, PortalSwitch } from './portal';
import { portalGuard } from './portal.guard';

@Component({ template: '' })
class Page {}

describe('portalGuard', () => {
  const portal = signal<Portal | null>(null);
  const hasBothPortals = signal(false);
  const switchPortal = vi.fn<(portal: Portal) => Promise<PortalSwitch>>();
  let router: Router;

  beforeEach(() => {
    switchPortal.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'my-children', canMatch: [portalGuard('guardian')], component: Page },
          { path: 'unavailable', component: Page },
          { path: 'students', component: Page },
          { path: 'auth/guardian-portal-closed', component: Page },
        ]),
        { provide: AuthService, useValue: { portal, hasBothPortals, switchPortal } },
      ],
    });
    router = TestBed.inject(Router);
  });

  it.each<[string, Portal | null, boolean]>([
    ['who has one portal, even the other one', 'staff', false],
    ['whose portals are not known', null, false],
    ['who is in this portal', 'guardian', true],
  ])('lets someone pass %s', async (_, active, both) => {
    portal.set(active);
    hasBothPortals.set(both);
    await router.navigateByUrl('/my-children');
    expect(router.url).toBe('/my-children');
    expect(switchPortal).not.toHaveBeenCalled();
  });

  it('switches portal first, then opens the page', async () => {
    portal.set('staff');
    hasBothPortals.set(true);
    let answer!: (result: PortalSwitch) => void;
    switchPortal.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const opened = router.navigateByUrl('/my-children');
    await Promise.resolve();
    expect(switchPortal).toHaveBeenCalledWith('guardian');
    expect(router.url).toBe('/');
    answer('switched');
    await opened;
    expect(router.url).toBe('/my-children');
  });

  it('goes to the "could not be opened" page when the switch fails, keeping the address', async () => {
    portal.set('staff');
    hasBothPortals.set(true);
    switchPortal.mockResolvedValue('failed');
    await router.navigateByUrl('/my-children?tab=results');
    expect(router.parseUrl(router.url).queryParams).toEqual({
      returnUrl: '/my-children?tab=results',
    });
    expect(router.url.startsWith('/unavailable?')).toBe(true);
  });

  it('goes to the page that says so when the portal is closed', async () => {
    portal.set('staff');
    hasBothPortals.set(true);
    switchPortal.mockResolvedValue('closed');
    await router.navigateByUrl('/my-children');
    expect(router.url).toBe('/auth/guardian-portal-closed');
  });

  it('stays on the page when the user gives the switch up', async () => {
    portal.set('staff');
    hasBothPortals.set(true);
    await router.navigateByUrl('/students');
    switchPortal.mockResolvedValue('dropped');
    await router.navigateByUrl('/my-children');
    expect(router.url).toBe('/students');
  });

  it('leaves it to the other guards when the role turns out to be gone', async () => {
    portal.set('staff');
    hasBothPortals.set(true);
    switchPortal.mockImplementation(async () => {
      hasBothPortals.set(false);
      return 'failed';
    });
    await router.navigateByUrl('/my-children');
    expect(router.url).toBe('/my-children');
  });
});
