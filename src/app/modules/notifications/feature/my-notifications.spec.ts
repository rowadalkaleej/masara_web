import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { EffectiveSettingsService, PortalLinks } from '@core';
import {
  canBePressed,
  expectFocusNotNowOn,
  expectFocusOn,
  expectFocusWaitsOn,
} from '@shared/testing';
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
  async function show(change: Partial<NotificationItem>, totalCount = 1) {
    const read = new Subject<void>();
    const markRead = vi.fn(() => read);
    const mine = vi.fn<NotificationsApi['mine']>(() =>
      of({
        unreadCount: 1,
        page: { items: [{ ...item, ...change }], page: 1, pageSize: 20, totalCount },
      }),
    );
    const markAllRead = vi.fn(() => read);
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
        { provide: NotificationsApi, useValue: { mine, markRead, markAllRead } },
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
    return { el, read, markRead, markAllRead, mine, open, settle: () => fixture.whenStable() };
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

  it('has each name that the API marked in its own language, in the title and the text', async () => {
    const { el } = await show({
      titleAr: 'خبر عن \u2068Salem\u2069',
      bodyAr: 'أبلغت \u2068Mona\u2069 \u2068سارة\u2069 في 2026-12-20.',
    });
    const names = (selector: string) =>
      [...el.querySelector(selector)!.querySelectorAll('bdi')].map((b) => [b.textContent, b.lang]);
    expect(names('.item strong')).toEqual([['\u2068Salem\u2069', 'en']]);
    expect(names('.item strong + span')).toEqual([
      ['\u2068Mona\u2069', 'en'],
      ['\u2068سارة\u2069', ''],
    ]);
  });

  it('shows one from before the marks as it is', async () => {
    const { el } = await show({ titleAr: 'خبر عن Salem', bodyAr: 'أبلغت Mona سارة.' });
    expect(el.querySelector('.item strong')!.textContent!.trim()).toBe('خبر عن Salem');
    expect(el.querySelector('.item strong + span')!.textContent!.trim()).toBe('أبلغت Mona سارة.');
    expect(el.querySelector('.item strong bdi, .item strong + span bdi')).toBeNull();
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

  it('leaves the focus on "Mark all as read", which then has nothing to do', async () => {
    const { el, read, markAllRead, mine, settle } = await show({});
    const all = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('notifications.markAllRead'),
    )!;
    all.focus();
    all.click();
    await settle();
    expectFocusWaitsOn('notifications.markAllRead');
    all.click();
    expect(markAllRead).toHaveBeenCalledTimes(1);
    mine.mockReturnValue(
      of({ unreadCount: 0, page: { items: [], page: 1, pageSize: 20, totalCount: 0 } }),
    );
    read.next();
    read.complete();
    await settle();
    expectFocusNotNowOn('notifications.markAllRead', 'notifications.nothingUnread');
  });

  it('can mark all as read again when that failed', async () => {
    const { el, read, settle } = await show({});
    const all = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('notifications.markAllRead'),
    )!;
    all.focus();
    all.click();
    read.error({ status: 503 });
    await settle();
    expect(canBePressed(expectFocusOn('notifications.markAllRead'))).toBe(true);
  });

  it.each([{ readAt: at }, { handledAt: at }])('has nothing to dismiss once %o', async (change) => {
    const { el } = await show(change);
    expect(el.querySelectorAll('li button')).toHaveLength(1);
  });

  it('leaves the focus on "Next" on the last page and on "Previous" on the first', async () => {
    const { el, mine, settle } = await show({}, 30);
    const press = async (name: string) => {
      const button = [...el.querySelectorAll<HTMLElement>('.pager button')].find((b) =>
        b.textContent!.includes(name),
      )!;
      button.focus();
      button.click();
      await settle();
    };
    await press('notifications.next');
    expect(mine).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expectFocusNotNowOn('notifications.next', 'notifications.lastPage');
    await press('notifications.previous');
    expect(mine).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expectFocusNotNowOn('notifications.previous', 'notifications.firstPage');
    await press('notifications.previous');
    expect(mine).toHaveBeenCalledTimes(3);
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
