import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, provideTransloco } from '@jsverse/transloco';
import { AuthService, EffectiveSettingsService, PortalLinks } from '@core';
import { ConfirmService } from '@shared';
import { Observable, Subject, config, of, throwError } from 'rxjs';
import { NotificationsApi } from './data-access/notifications.api';
import { notificationsRoutes } from './notifications.routes';

describe('notifications routes', () => {
  /** Opens the user's own list, with `texts` as the answer for the module's translation file. */
  async function open(texts: Observable<Translation>) {
    const asked = vi.fn();
    class Loader {
      getTranslation(path: string): Observable<Translation> {
        asked(path);
        return path === 'notifications/en' ? texts : of({});
      }
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'notifications', children: notificationsRoutes }]),
        provideTransloco({
          config: { availableLangs: ['en'], defaultLang: 'en', failedRetries: 0, prodMode: true },
          loader: Loader,
        }),
        {
          provide: NotificationsApi,
          useValue: {
            mine: () =>
              of({ unreadCount: 0, page: { items: [], page: 1, pageSize: 20, totalCount: 0 } }),
          },
        },
        { provide: PortalLinks, useValue: {} },
        { provide: EffectiveSettingsService, useValue: {} },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const opened = harness.navigateByUrl('/notifications');
    await vi.waitFor(() => expect(asked).toHaveBeenCalledWith('notifications/en'));
    const names = () =>
      [...harness.fixture.nativeElement.querySelectorAll('button[matButton]')].map((b: Element) =>
        b.textContent.trim(),
      );
    return { harness, opened, names };
  }

  it('shows the page once its texts are there, never with empty buttons', async () => {
    const texts = new Subject<Translation>();
    const { harness, opened, names } = await open(texts);
    // Time for a page that does not wait to be drawn.
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
    expect(names()).toEqual([]);

    texts.next({ markAllRead: 'Mark all as read' });
    texts.complete();
    await opened;
    harness.detectChanges();
    expect(names()).toEqual(['Mark all as read']);
  });

  it('still opens the page when its texts cannot be loaded', async () => {
    // The transloco pipe does not handle the failure either: keep its report out of the test run.
    const { onUnhandledError } = config;
    config.onUnhandledError = () => undefined;
    try {
      const { harness, opened } = await open(throwError(() => new Error('offline')));
      await opened;
      expect(harness.routeNativeElement?.tagName).toBe('APP-MY-NOTIFICATIONS');
      await new Promise((resolve) => setTimeout(resolve));
    } finally {
      config.onUnhandledError = onUnhandledError;
    }
  });

  it('asks before typed texts of a template are left behind', async () => {
    const ask = vi.fn(() => Promise.resolve(false));
    const template = { id: 't1', key: 'iep.edited', channel: 'Sms', version: 1 };
    const texts = { titleAr: 'ع', titleEn: 'T', bodyAr: 'نص', bodyEn: 'Text' };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'notifications', children: notificationsRoutes },
          { path: 'home', children: [] },
        ]),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            missingHandler: { logMissingKey: false },
          },
          loader: class {
            getTranslation = () => of({});
          },
        }),
        {
          provide: AuthService,
          useValue: {
            hasBothPortals: () => false,
            isAuthenticated: () => true,
            hasPermission: () => true,
            hasAnyPermission: () => true,
          },
        },
        {
          provide: NotificationsApi,
          useValue: { templates: () => of([{ ...template, ...texts }]) },
        },
        { provide: ConfirmService, useValue: { ask } },
      ],
    });
    const harness = await RouterTestingHarness.create('/notifications/templates');
    const body = harness.routeNativeElement!.querySelector<HTMLTextAreaElement>('#tpl-bodyEn')!;
    body.value = 'Our words';
    body.dispatchEvent(new Event('input'));

    await harness.navigateByUrl('/home');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/notifications/templates');

    ask.mockResolvedValueOnce(true);
    await harness.navigateByUrl('/home');
    expect(TestBed.inject(Router).url).toBe('/home');
  });
});
