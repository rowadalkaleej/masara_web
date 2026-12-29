import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, NotificationService, provideHttp, provideTheme } from '@core';
import { DeliveryItem } from '../data-access/notifications.api';
import { DeliveriesPage } from './deliveries';

const URL = '/api/v1/notifications/deliveries';

const delivery = (status: DeliveryItem['status']): DeliveryItem => ({
  id: 'd1',
  notificationId: 'n1',
  userId: 'u1',
  templateKey: 'conversations.message_posted',
  channel: 'Sms',
  destination: '+9665******01',
  status,
  attempts: 0,
  lastError: null,
  createdAt: '2026-12-28T10:00:00Z',
  sentAt: null,
});

describe('DeliveriesPage', () => {
  async function open(item: DeliveryItem) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, ar: {} },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const fixture = TestBed.createComponent(DeliveriesPage);
    const http = TestBed.inject(HttpTestingController);
    const answerList = async () => {
      await fixture.whenStable();
      http
        .expectOne((r) => r.url === URL)
        .flush({ items: [item], page: 1, pageSize: 50, totalCount: 1 });
      await fixture.whenStable();
    };
    fixture.detectChanges();
    await answerList();
    const el = fixture.nativeElement as HTMLElement;
    const retry = () =>
      [...el.querySelectorAll('button')].find((b) =>
        b.textContent!.includes('notifications.deliveries.retry'),
      );
    return { el, http, answerList, retry };
  }

  it('says that a message was not sent because the portal was closed, and offers no retry', async () => {
    const { el, retry } = await open(delivery('PortalClosed'));
    expect(el.textContent).toContain('notifications.deliveries.statuses.PortalClosed');
    expect(el.querySelector('.tag-problem')).toBeNull();
    expect(retry()).toBeUndefined();
  });

  it.each([
    ['Sent', 'notifications.deliveries.retried'],
    ['PortalClosed', 'notifications.deliveries.notSent'],
  ] as const)('says what came of trying a failed one again: %s', async (status, message) => {
    const { http, answerList, retry } = await open(delivery('Failed'));
    retry()!.click();
    http.expectOne(`${URL}/d1/retry`).flush(delivery(status));
    await answerList();
    const told = TestBed.inject(NotificationService).notifications();
    expect(told.map((n) => n.messageKey)).toEqual([message]);
  });
});
