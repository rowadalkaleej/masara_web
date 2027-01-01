import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, Portal, PortalLinks } from '@core';
import { NotificationBell } from './notification-bell';

describe('NotificationBell', () => {
  const open = vi.fn(() => Promise.resolve());

  function setUp() {
    open.mockClear();
    TestBed.configureTestingModule({
      imports: [
        NotificationBell,
        TranslocoTestingModule.forRoot({
          langs: { en: { 'layout.notifications.open': 'Notifications, {{count}} unread' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: PortalLinks, useValue: { open } },
      ],
    });
    const controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(NotificationBell);
    return { controller, fixture };
  }

  async function openItem(item: { link: string | null; portal?: Portal | null }) {
    const { controller, fixture } = setUp();
    const answer = () =>
      controller
        .match((r) => r.url === '/api/v1/notifications/me')
        .forEach((r) =>
          r.flush({
            unreadCount: 1,
            page: { items: [{ id: 'n1', titleAr: 'New', titleEn: 'New', ...item }] },
          }),
        );
    answer();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    answer();
    fixture.detectChanges();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('button[mat-menu-item]')!.click();
    controller.expectOne('/api/v1/notifications/me/n1/read').flush(null);
    return open;
  }

  it('marks the notification as read and opens its link in the portal it belongs to', async () => {
    const open = await openItem({ link: '/my-children/s1', portal: 'guardian' });
    expect(open).toHaveBeenCalledExactlyOnceWith('/my-children/s1', 'guardian');
  });

  it('only marks a notification without a link as read', async () => {
    const open = await openItem({ link: null, portal: 'guardian' });
    expect(open).not.toHaveBeenCalled();
  });

  it('has each name that the API marked in its own language', () => {
    const { controller, fixture } = setUp();
    const titleAr = 'خبر عن \u2068Salem\u2069';
    controller
      .expectOne((r) => r.url === '/api/v1/notifications/me')
      .flush({
        unreadCount: 2,
        page: {
          items: [
            { id: 'n1', titleAr },
            { id: 'n2', titleAr: 'رسالة جديدة' },
          ],
        },
      });
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();
    const items = [...document.querySelectorAll('button[mat-menu-item]')];
    expect(items.map((i) => i.textContent!.trim())).toEqual([titleAr, 'رسالة جديدة']);
    expect(
      items.map((i) => [...i.querySelectorAll('bdi')].map((b) => [b.textContent, b.lang])),
    ).toEqual([[['\u2068Salem\u2069', 'en']], []]);
  });

  it.each([
    [7, '7'],
    [99, '99'],
    [120, '99+'],
  ])('has %i unread, and is named after what its badge shows', (unreadCount, shown) => {
    const { controller, fixture } = setUp();
    controller
      .expectOne((r) => r.url === '/api/v1/notifications/me')
      .flush({ unreadCount, page: { items: [] } });
    fixture.detectChanges();
    const bell = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(bell.querySelector('.badge')!.textContent).toBe(shown);
    expect(bell.getAttribute('aria-label')).toBe(`Notifications, ${shown} unread`);
  });

  it('says that there are none only once that is known, and that they could not be read', () => {
    const { controller, fixture } = setUp();
    const url = (r: { url: string }) => r.url === '/api/v1/notifications/me';
    const first = controller.expectOne(url);
    const bell = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    const menu = () => document.querySelector('.bell-menu')!.textContent;
    fixture.detectChanges();
    bell.click();
    fixture.detectChanges();
    expect(menu()).toContain('common.loading');
    expect(menu()).not.toContain('layout.notifications.empty');

    first.flush(null, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(menu()).toContain('common.loadFailed');
    expect(menu()).not.toContain('layout.notifications.empty');

    document.dispatchEvent(new Event('visibilitychange'));
    controller.expectOne(url).flush({ unreadCount: 0, page: { items: [] } });
    fixture.detectChanges();
    expect(menu()).toContain('layout.notifications.empty');
  });
});
