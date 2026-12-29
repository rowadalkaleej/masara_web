import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { ConfirmService } from '@shared';
import { Subject, of, throwError } from 'rxjs';
import { CP } from '../data-access/permissions';
import { LiveEvent } from '../data-access/live-events';
import { BranchInbox } from '../feature-branch-inbox/branch-inbox';
import {
  conversation,
  intersect,
  item,
  linkedReport,
  pageOf,
  render,
  reportRequest,
  riyadh,
} from '../testing';
import { ConversationPage } from './conversation';

const guardian = { permissions: [CP.myChildrenView], isGuardian: true };
const staff = { permissions: [CP.studentsView] };

/** How often the menu counted again. */
async function open(
  who: { permissions: string[]; isGuardian?: boolean },
  api: Record<string, unknown> = {},
) {
  const load = vi.fn(() => of({}));
  const page = await render(ConversationPage, {
    ...who,
    inputs: { id: 'c1' },
    api: {
      conversation: () => of({ ...conversation, canClose: true }),
      myChildren: () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]),
      close: () => of(undefined),
      reply: () => of(conversation.messages[1]),
      ...api,
    },
    providers: [{ provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } }],
  });
  TestBed.inject(NavBadgesService).register(load);
  const read = async () => {
    intersect(page.el.querySelectorAll('.messages > li')[1], 1);
    await page.settle();
  };
  const reply = async () => {
    page.type('#reply', 'Thank you.');
    await page.submit();
  };
  return { ...page, load, read, reply };
}

describe('the counts of the menu', () => {
  it('are read again at once when a guardian opened something new', async () => {
    const { load, read } = await open(guardian);
    expect(load).not.toHaveBeenCalled();
    await read();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('are read again when they opened a report request that was answered without a message', async () => {
    const told = new Subject<void>();
    const read = vi.fn(() => told);
    const { load } = await open(guardian, {
      conversation: () => of({ ...reportRequest, lines: [linkedReport] }),
      read,
    });
    expect(read).toHaveBeenCalledExactlyOnceWith('c1', null);
    expect(load).not.toHaveBeenCalled();
    told.complete();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('are not when the API did not learn of it', async () => {
    const { load, read } = await open(guardian, {
      read: () => throwError(() => ({ status: 503 })),
    });
    await read();
    expect(load).not.toHaveBeenCalled();
  });

  it('are read again when a Supervisor answered or closed one, not when they read it', async () => {
    const { load, read, reply, press } = await open(staff);
    await read();
    expect(load).not.toHaveBeenCalled();
    await reply();
    expect(load).toHaveBeenCalledTimes(1);
    await press('conversations.close.action');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('stay when a guardian writes: nothing they count changes', async () => {
    const { load, reply } = await open(guardian);
    await reply();
    expect(load).not.toHaveBeenCalled();
  });
});

describe('the count of what waits for a Supervisor, when others change it', () => {
  const at = '2026-12-22T09:00:00Z';
  const opened: LiveEvent = {
    name: 'conversationOpened',
    data: {
      ...{ conversationId: 'c7', messageId: 'm7' },
      ...{ status: 'WaitingForSupervisor', lastMessageAt: at },
    },
  };
  const answered: LiveEvent = {
    name: 'statusChanged',
    data: { conversationId: 'c7', status: 'WaitingForGuardian', lastMessageAt: at },
  };
  const closed: LiveEvent = {
    name: 'statusChanged',
    data: { conversationId: 'c7', status: 'Closed', lastMessageAt: at },
  };
  const gone: LiveEvent = { name: 'conversationGone', data: { conversationId: 'c7' } };
  const overdue: LiveEvent = { name: 'conversationOverdue', data: { conversationId: 'c7' } };
  const typing: LiveEvent = {
    name: 'typing',
    data: { conversationId: 'c7', role: 'Guardian', forSeconds: 6 },
  };

  /** Opens the screen as someone with this role in the active branch. */
  async function openAs(systemKey: string, screen: typeof BranchInbox | typeof ConversationPage) {
    const load = vi.fn(() => of({}));
    const page = await render<unknown>(screen, {
      ...staff,
      ...(screen === ConversationPage ? { inputs: { id: 'c1' } } : {}),
      branch: { ...riyadh, roles: [{ id: 'r', nameAr: '', nameEn: '', systemKey }] },
      api: {
        conversation: () => of(conversation),
        branchInbox: () => of(pageOf(item)),
        mySpecialEducationScope: () => of({ isHeadSupervisor: false, supervisorBranches: [] }),
      },
    });
    TestBed.inject(NavBadgesService).register(load);
    vi.useFakeTimers();
    const tell = async (...events: LiveEvent[]) => {
      load.mockClear();
      events.forEach((event) => page.live.send(event));
      await vi.advanceTimersByTimeAsync(300);
      return load.mock.calls.length;
    };
    return { ...page, load, tell };
  }
  afterEach(() => vi.useRealTimers());

  it.each([
    ['inbox', BranchInbox],
    ['page of another conversation', ConversationPage],
  ])('follows a new question, an answer, a close and a hide on the %s', async (_, screen) => {
    const { tell } = await openAs('branch_special_education_supervisor', screen);
    for (const event of [opened, answered, closed, gone]) expect(await tell(event)).toBe(1);
    expect(await tell(opened, answered, closed)).toBe(1);
    expect(await tell(overdue, typing)).toBe(0);
  });

  it.each(['special_education_supervisor', 'branch_manager', 'company_admin'])(
    'is not read for %s, who has none',
    async (role) => {
      const { tell } = await openAs(role, BranchInbox);
      expect(await tell(opened, closed)).toBe(0);
    },
  );

  it('is still read when the screen closes just after the change', async () => {
    const { fixture, live, load } = await openAs(
      'branch_special_education_supervisor',
      BranchInbox,
    );
    live.send(closed);
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(300);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
