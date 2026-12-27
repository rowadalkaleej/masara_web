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
  handledAt: null,
  portal: 'guardian',
};

const at = '2026-12-21T07:00:00Z';

describe('MyNotificationsPage', () => {
  async function show(change: Partial<NotificationItem>) {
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
    const el = fixture.nativeElement as HTMLElement;
    return { el, read, markRead, mine, open };
  }

  async function openItem(change: Partial<NotificationItem>) {
    const shown = await show(change);
    shown.el.querySelector<HTMLButtonElement>('.item')!.click();
    return shown;
  }

  it.each([
    { state: 'unread', change: {}, unread: true, handled: false },
    { state: 'read', change: { readAt: at }, unread: false, handled: false },
    { state: 'handled', change: { handledAt: at }, unread: false, handled: true },
    {
      state: 'read and handled',
      change: { readAt: at, handledAt: at },
      unread: false,
      handled: true,
    },
  ])('marks one that is $state', async ({ change, unread, handled }) => {
    const { el } = await show(change);
    expect(!!el.querySelector('li.unread')).toBe(unread);
    expect(el.querySelector('.item app-tag')?.textContent).toBe(
      handled ? 'notifications.handled' : undefined,
    );
  });

  it('marks a handled one as read when it is opened', async () => {
    const { read, markRead, open } = await openItem({ handledAt: at });
    expect(markRead).toHaveBeenCalledExactlyOnceWith('n1');
    read.next();
    expect(open).toHaveBeenCalledExactlyOnceWith('/conversations/c1', 'guardian');
  });

  it('marks it as read, then opens its link in the portal it belongs to', async () => {
    const { read, markRead, open } = await openItem({});
    expect(markRead).toHaveBeenCalledExactlyOnceWith('n1');
    expect(open).not.toHaveBeenCalled();
    read.next();
    expect(open).toHaveBeenCalledExactlyOnceWith('/conversations/c1', 'guardian');
  });

  it('dismisses one without opening its link', async () => {
    const { el, read, markRead, mine, open } = await show({});
    el.querySelector<HTMLButtonElement>('li > button:not(.item)')!.click();
    expect(markRead).toHaveBeenCalledExactlyOnceWith('n1');
    expect(document.activeElement === document.body || !!el.querySelector('.item')).toBe(true);
    read.next();
    TestBed.tick();
    expect(open).not.toHaveBeenCalled();
    expect(mine).toHaveBeenCalledTimes(2);
  });

  it.each([{ readAt: at }, { handledAt: at }])('has nothing to dismiss once %o', async (change) => {
    const { el } = await show(change);
    expect(el.querySelectorAll('li button')).toHaveLength(1);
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
