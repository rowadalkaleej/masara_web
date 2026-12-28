import { Observable, Subject, of, throwError } from 'rxjs';
import { LiveEvent, changesLists } from './data-access/live-events';
import { ConversationItem, InboxItem, Page } from './data-access/models';
import { BranchInbox } from './feature-branch-inbox/branch-inbox';
import { AddedConversations } from './feature-added-conversations/added-conversations';
import { MyConversations } from './feature-my-conversations/my-conversations';
import { buttonIn, item, pageOf, render, riyadh } from './testing';

const at = '2026-12-22T09:00:00Z';
const second: ConversationItem = { ...item, id: 'c2', title: 'About the bus' };
const connected: LiveEvent = { name: 'connected', data: { keepAliveSeconds: 15 } };
const posted: LiveEvent = {
  name: 'messagePosted',
  data: { conversationId: 'c2', messageId: 'm9', lastMessageAt: at },
};
const opened: LiveEvent = {
  name: 'conversationOpened',
  data: {
    conversationId: 'c3',
    messageId: 'm1',
    status: 'WaitingForSupervisor',
    lastMessageAt: at,
  },
};
const status: LiveEvent = {
  name: 'statusChanged',
  data: { conversationId: 'c1', status: 'WaitingForGuardian', lastMessageAt: at },
};

type Load = (...args: unknown[]) => Observable<Page<ConversationItem>>;

it('knows that a report in a request changes the lists, as a message does', () => {
  expect(
    changesLists({ name: 'reportsChanged', data: { conversationId: 'c1', lastMessageAt: at } }),
  ).toBe(true);
});

describe.each([
  { name: 'BranchInbox', call: 'branchInbox', rows: 'tbody tr.mat-mdc-row' },
  { name: 'MyConversations', call: 'mine', rows: 'ul.list > li' },
  { name: 'AddedConversations', call: 'added', rows: 'ul.list > li' },
] as const)('$name, live', ({ name, call, rows }) => {
  async function open(first: Page<ConversationItem> = pageOf(item, second)) {
    const shown = { stored: first };
    const load = vi.fn<Load>(() => of(shown.stored));
    const options = { api: { [call]: load } };
    const screen =
      name === 'BranchInbox'
        ? await render(BranchInbox, options)
        : name === 'MyConversations'
          ? await render(MyConversations, options)
          : await render(AddedConversations, options);
    vi.useFakeTimers();
    const { el, fixture } = screen;
    return {
      el,
      fixture,
      live: screen.live,
      shown,
      load,
      wait: async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        fixture.detectChanges();
      },
      links: () => [...el.querySelectorAll(`${rows} a`)].map((a) => a.getAttribute('href')),
    };
  }
  /** What the API was asked for, without the branch. */
  const lastQuery = (load: { mock: { lastCall?: unknown[] } }) => load.mock.lastCall!.slice(-2);

  afterEach(() => vi.useRealTimers());

  it('shows a new message, a new conversation and a new status, in the order of the API', async () => {
    const { el, live, shown, links, wait } = await open();
    expect(links()).toEqual(['/conversations/c1', '/conversations/c2']);

    shown.stored = pageOf(second, item);
    live.send(posted);
    await wait(300);
    expect(links()).toEqual(['/conversations/c2', '/conversations/c1']);

    shown.stored = pageOf({ ...item, id: 'c3' }, second, item);
    live.send(opened);
    await wait(300);
    expect(links()).toEqual(['/conversations/c3', '/conversations/c2', '/conversations/c1']);

    shown.stored = pageOf({ ...item, status: 'WaitingForGuardian' });
    live.send(status);
    await wait(300);
    expect(el.querySelector(rows)!.textContent).toContain('WaitingForGuardian');
  });

  it('asks once for a burst and after every connect, and not for what no list shows', async () => {
    const { live, load, wait } = await open();
    load.mockClear();
    for (const event of [posted, opened, status, posted]) live.send(event);
    await wait(1000);
    expect(load).toHaveBeenCalledTimes(1);
    live.send(connected);
    await wait(1000);
    expect(load).toHaveBeenCalledTimes(2);

    live.send({ name: 'typing', data: { conversationId: 'c1', role: 'Guardian', forSeconds: 6 } });
    live.send({
      name: 'messageChanged',
      data: { conversationId: 'c1', messageId: 'm1', change: 'Edited' },
    });
    await wait(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps the page, the rows and their focus, with nothing said to be loading', async () => {
    const { el, fixture, live, shown, load, links, wait } = await open({
      ...pageOf(item, second),
      totalCount: 45,
    });
    // As the router does when the address says so (conversations.paging.spec).
    const query = name === 'BranchInbox' ? { page: '2', branchId: riyadh.id } : { page: '2' };
    for (const [key, value] of Object.entries(query)) fixture.componentRef.setInput(key, value);
    await wait(0);
    expect(lastQuery(load).at(-1)).toEqual({ page: 2, pageSize: 20 });

    const row = el.querySelector(rows);
    const link = el.querySelector<HTMLElement>(`${rows} a`)!;
    link.focus();
    const answer = new Subject<Page<ConversationItem>>();
    load.mockReturnValueOnce(answer);
    live.send(posted);
    await wait(300);
    expect(lastQuery(load)).toEqual([{ page: 2, pageSize: 20 }, true]);
    expect(el.querySelector('mat-progress-bar')).toBeNull();
    expect(el.textContent).not.toContain('common.loading');
    expect(links()).toHaveLength(2);

    answer.next({ ...shown.stored, page: 2 });
    answer.complete();
    await wait(0);
    expect(el.querySelector(rows)).toBe(row);
    expect(document.activeElement).toBe(link);
  });

  it('keeps the list when it cannot be read, says so quietly, and tries again', async () => {
    const { el, live, load, links, wait } = await open();
    load.mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })));
    live.send(posted);
    await wait(300);
    expect(links()).toHaveLength(2);
    expect(el.textContent).not.toContain('conversations.failed');
    expect(el.textContent).toContain('conversations.live.down');
    await wait(2000);
    expect(el.textContent).not.toContain('conversations.live.down');
  });

  it('says what is wrong with the connection, and lets it go with the page', async () => {
    const { el, fixture, live, load, wait } = await open();
    live.problem.set('elsewhere');
    await wait(0);
    expect(el.textContent).toContain('conversations.live.elsewhere');
    buttonIn(el, 'conversations.live.resume')!.click();
    expect(live.resume).toHaveBeenCalledTimes(1);

    load.mockClear();
    live.send(posted);
    fixture.destroy();
    expect(live.isUsed()).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).not.toHaveBeenCalled();
  });
});

it('shows the overdue mark in the branch inbox as soon as it is told, until the status changes', async () => {
  let stored = pageOf<InboxItem>({ ...item, isOverdue: false });
  const { el, fixture, live } = await render(BranchInbox, {
    api: { branchInbox: () => of(stored) },
  });
  const isMarked = () => el.querySelector('tbody')!.textContent!.includes('inbox.overdue');
  vi.useFakeTimers();
  try {
    const tell = async (event: LiveEvent) => {
      live.send(event);
      await vi.advanceTimersByTimeAsync(300);
      fixture.detectChanges();
    };
    expect(isMarked()).toBe(false);
    stored = pageOf<InboxItem>({ ...item, isOverdue: true });
    await tell({ name: 'conversationOverdue', data: { conversationId: 'c1' } });
    expect(isMarked()).toBe(true);

    // Closing leaves the time of the last message as it was.
    stored = pageOf<InboxItem>({ ...item, status: 'Closed', isOverdue: false });
    await tell({
      name: 'statusChanged',
      data: { conversationId: 'c1', status: 'Closed', lastMessageAt: item.lastMessageAt },
    });
    expect(isMarked()).toBe(false);
    expect(el.querySelector('tbody')!.textContent).toContain('status.staff.Closed');
  } finally {
    vi.useRealTimers();
  }
});

it('takes a conversation out of the list of a care team member who is removed from it', async () => {
  let stored = pageOf(item, second);
  const { el, fixture, live } = await render(AddedConversations, {
    api: { added: () => of(stored) },
  });
  expect(el.textContent).toContain('conversations.status.staff.WaitingForSupervisor');
  vi.useFakeTimers();
  try {
    stored = pageOf(second);
    live.send({ name: 'membersChanged', data: { conversationId: 'c1' } });
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();
    expect(el.textContent).not.toContain(item.title);
    expect(el.textContent).toContain(second.title);
  } finally {
    vi.useRealTimers();
  }
});

it.each([
  { name: 'branch inbox', screen: BranchInbox, call: 'branchInbox' },
  { name: "guardian's list", screen: MyConversations, call: 'mine' },
  { name: "care team member's list", screen: AddedConversations, call: 'added' },
])('takes a conversation that was hidden or moved out of the $name', async ({ screen, call }) => {
  let stored = pageOf(item, second);
  const { el, fixture, live } = await render<unknown>(screen, {
    api: { [call]: () => of(stored) },
  });
  expect(el.textContent).toContain(item.title);
  vi.useFakeTimers();
  try {
    stored = pageOf(second);
    live.send({ name: 'conversationGone', data: { conversationId: 'c1' } });
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();
    expect(el.textContent).not.toContain(item.title);
    expect(el.textContent).toContain(second.title);
  } finally {
    vi.useRealTimers();
  }
});

it('marks a conversation that the Head Supervisor hid in another window', async () => {
  let stored = pageOf<InboxItem>({ ...item, isHidden: false, isOverdue: true });
  const { el, fixture, live } = await render(BranchInbox, {
    api: { branchInbox: () => of(stored) },
  });
  const row = () => el.querySelector('tbody')!.textContent!;
  expect(row()).not.toContain('history.hidden.label');
  vi.useFakeTimers();
  try {
    stored = pageOf<InboxItem>({ ...item, isHidden: true, isOverdue: false });
    live.send({ name: 'conversationGone', data: { conversationId: 'c1' } });
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();
    expect(row()).toContain(item.title);
    expect(row()).toContain('history.hidden.label');
    expect(row()).not.toContain('inbox.overdue');
  } finally {
    vi.useRealTimers();
  }
});

it('does not open the live connection for a branch inbox without a branch', async () => {
  const { live } = await render(BranchInbox, { api: {}, branch: null });
  expect(live.isUsed()).toBe(false);
});
