import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { Portal } from '../auth/portal';
import { NotificationService } from '../notifications/notification.service';
import { PortalLinks } from './portal-links';

describe('PortalLinks', () => {
  function setUp(options: { both?: boolean; active?: Portal | null; switches?: boolean } = {}) {
    const done: string[] = [];
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const switchPortal = vi.fn(async (portal: Portal) => {
      await answered;
      done.push(`switched to ${portal}`);
      return options.switches ?? true;
    });
    const navigateByUrl = vi.fn(async (url: string) => {
      done.push(`opened ${url}`);
      return true;
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            portal: signal(options.active === undefined ? 'staff' : options.active),
            hasBothPortals: signal(options.both ?? true),
            switchPortal,
          },
        },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    const toasts = () =>
      TestBed.inject(NotificationService)
        .notifications()
        .map((n) => [n.severity, n.messageKey]);
    return { links: TestBed.inject(PortalLinks), done, answer, switchPortal, toasts };
  }

  it('switches to the portal of the link, and opens it only after that', async () => {
    const { links, done, answer, toasts } = setUp();
    const opened = links.open('/my-children/s1', 'guardian');
    await Promise.resolve();
    expect(done).toEqual([]);
    answer();
    await opened;
    expect(done).toEqual(['switched to guardian', 'opened /my-children/s1']);
    expect(toasts()).toEqual([]);
  });

  it('stays where it is and says so when the switch fails', async () => {
    const { links, done, answer, toasts } = setUp({ switches: false });
    answer();
    await links.open('/my-children/s1', 'guardian');
    expect(done).toEqual(['switched to guardian']);
    expect(toasts()).toEqual([['error', 'errors.unavailable']]);
  });

  it.each<[string, Parameters<typeof setUp>[0], Portal | null | undefined]>([
    ['it belongs to the active portal', {}, 'staff'],
    ['it belongs to no portal', {}, null],
    ['an older API does not say its portal', {}, undefined],
    ['the person has one portal', { both: false }, 'guardian'],
    ['no portal is known', { both: false, active: null }, 'guardian'],
  ])('only opens the link when %s', async (_, options, portal) => {
    const { links, done, switchPortal } = setUp(options);
    await links.open('/page', portal);
    expect(switchPortal).not.toHaveBeenCalled();
    expect(done).toEqual(['opened /page']);
  });
});
