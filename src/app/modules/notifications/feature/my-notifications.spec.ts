import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { EffectiveSettingsService, PortalLinks } from '@core';
import { Subject, of } from 'rxjs';
import { NotificationItem, NotificationsApi } from '../data-access/notifications.api';
import { MyNotificationsPage } from './my-notifications';

const item: NotificationItem = {
  id: 'n1',
  templateKey: 'conversations.message_posted',
  titleAr: 'New',
  titleEn: 'New',
  bodyAr: '',
  bodyEn: '',
  link: '/conversations/c1',
  studentId: null,
  createdAt: '2026-12-20T07:00:00Z',
  readAt: null,
  portal: 'guardian',
};

describe('MyNotificationsPage', () => {
  async function openItem(change: Partial<NotificationItem>) {
    const read = new Subject<void>();
    const markRead = vi.fn(() => read);
    const mine = vi.fn(() =>
      of({
        unreadCount: 1,
        page: { items: [{ ...item, ...change }], page: 1, pageSize: 20, totalCount: 1 },
      }),
    );
    const open = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      imports: [
        MyNotificationsPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: NotificationsApi, useValue: { mine, markRead } },
        { provide: PortalLinks, useValue: { open } },
        {
          provide: EffectiveSettingsService,
          useValue: {
            timeZone: () => 'Asia/Riyadh',
            dateFormat: () => 'dd/MM/yyyy',
            calendar: () => 'gregorian',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MyNotificationsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.item')!.click();
    return { read, markRead, mine, open };
  }

  it('marks it as read, then opens its link in the portal it belongs to', async () => {
    const { read, markRead, open } = await openItem({});
    expect(markRead).toHaveBeenCalledExactlyOnceWith('n1');
    expect(open).not.toHaveBeenCalled();
    read.next();
    expect(open).toHaveBeenCalledExactlyOnceWith('/conversations/c1', 'guardian');
  });

  it('opens the link of one that was read before', async () => {
    const { markRead, open } = await openItem({ readAt: '2026-12-21T07:00:00Z', portal: null });
    expect(markRead).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledExactlyOnceWith('/conversations/c1', null);
  });

  it('reads the list again after one without a link', async () => {
    const { read, mine, open } = await openItem({ link: null });
    read.next();
    TestBed.tick();
    expect(open).not.toHaveBeenCalled();
    expect(mine).toHaveBeenCalledTimes(2);
  });
});
