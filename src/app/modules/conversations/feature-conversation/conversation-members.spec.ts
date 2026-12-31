import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { expectFocusWaitsOn } from '@shared/testing';
import { Subject, of, throwError } from 'rxjs';
import { ConversationDetails, ConversationMember } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { buttonIn, conversation, omar, omarAdded, omarRemoved, render } from '../testing';
import { ConversationPage } from './conversation';

const membersChanged = {
  name: 'membersChanged' as const,
  data: { conversationId: 'c1' },
};

describe('care team members of a conversation', () => {
  /** What the API has; what is added, changed or removed is in it from then on. */
  function api(members: ConversationMember[] = [omar]) {
    const stored = {
      conversation: { ...conversation, canManageMembers: true, members } as ConversationDetails,
    };
    const set = (now: ConversationMember[]) =>
      (stored.conversation = { ...stored.conversation, members: now });
    return {
      stored,
      conversation: vi.fn(() => of(stored.conversation)),
      memberCandidates: vi.fn(() => of([omar.user])),
      addMember: vi.fn<(...args: unknown[]) => unknown>(() => {
        set([omar]);
        return of(omar);
      }),
      setMemberPermission: vi.fn<(...args: unknown[]) => unknown>(() => {
        const saved = { ...omar, permission: 'ReadAndWrite' as const };
        set([saved]);
        return of(saved);
      }),
      removeMember: vi.fn<(...args: unknown[]) => unknown>(() => {
        set([]);
        return of(undefined);
      }),
    };
  }
  const list = (el: HTMLElement) => el.querySelector<HTMLElement>('app-member-list')!;
  const open = async (fake: ReturnType<typeof api>) => {
    const screen = await render(ConversationPage, {
      userId: 'u2',
      inputs: { id: 'c1' },
      api: fake,
    });
    document.body.append(screen.el);
    return screen;
  };
  const dialog = () =>
    vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found).not.toBeNull();
      return found!;
    });

  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows a Supervisor who is in it, what they may do, and who added them and when', async () => {
    const { el } = await open(api());
    const member = list(el).querySelector('li')!.textContent!;
    expect(member).toContain('Omar Ali');
    expect(member).toContain('conversations.members.permissions.Read');
    expect(member).toContain('20/12/2026');
  });

  it('says of a member who left that they have no access now, and removes them for good', async () => {
    const left = { ...omar, hasAccess: false };
    const fake = api([left, { ...omar, user: { ...omar.user, userId: 'u6' } }]);
    const { el, settle } = await open(fake);
    const rows = [...list(el).querySelectorAll('li')];
    expect(rows.map((li) => li.textContent!.includes('conversations.members.noAccess'))).toEqual([
      true,
      false,
    ]);

    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    buttonIn(rows[0], 'common.remove')!.click();
    await settle();
    // They cannot open it as it is: the question is about their coming back.
    expect(ask.mock.lastCall![0].messageKey).toBe('conversations.members.remove.messageNoAccess');
    expect(fake.removeMember).toHaveBeenCalledExactlyOnceWith('c1', 'u5');
  });

  it('says that nobody was added, rather than showing nothing', async () => {
    const { el } = await open(api([]));
    expect(list(el).textContent).toContain('conversations.members.empty');
  });

  it('adds a care team member who may only read, unless writing is chosen', async () => {
    const fake = api([]);
    const { el, press, settle } = await open(fake);
    const success = vi.spyOn(TestBed.inject(NotificationService), 'success');
    await press('conversations.members.add.action');
    const box = await dialog();

    await press('conversations.members.add.submit', box);
    expect(fake.addMember).not.toHaveBeenCalled();
    expect(box.querySelector('.error')).not.toBeNull();

    box.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    const option = document.querySelector<HTMLElement>('mat-option')!;
    expect(option.textContent!.trim()).toBe('Omar Ali');
    option.click();
    await settle();
    await press('conversations.members.add.submit', box);
    expect(fake.addMember).toHaveBeenCalledExactlyOnceWith('c1', 'u5', 'Read');
    await vi.waitFor(async () => {
      await settle();
      expect(list(el).querySelector('li')?.textContent).toContain('Omar Ali');
    });
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('says why a member was not added, and offers the care team as it is now', async () => {
    const fake = api([]);
    fake.addMember.mockReturnValue(
      throwError(() => ({
        status: 409,
        code: 'conversations.members.not_on_care_team',
        title: '',
      })),
    );
    const { press, settle } = await open(fake);
    await press('conversations.members.add.action');
    const box = await dialog();
    box.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    document.querySelector<HTMLElement>('mat-option')!.click();
    await settle();
    box.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click();
    fake.memberCandidates.mockReturnValue(of([]));
    await press('conversations.members.add.submit', box);

    expect(fake.addMember).toHaveBeenCalledExactlyOnceWith('c1', 'u5', 'ReadAndWrite');
    expect(box.querySelector('.alert')!.textContent).toBe(
      'conversations.errors.members.not_on_care_team',
    );
    expect(box.textContent).toContain('conversations.members.add.none');
  });

  it('lets a member write, and keeps the focus on the button', async () => {
    const fake = api();
    const { el, press } = await open(fake);
    const button = list(el).querySelector<HTMLElement>('.permission')!;
    button.focus();
    await press('conversations.members.change.ReadAndWrite');
    expect(fake.setMemberPermission).toHaveBeenCalledExactlyOnceWith('c1', 'u5', 'ReadAndWrite');
    expect(list(el).textContent).toContain('conversations.members.permissions.ReadAndWrite');
    expect(buttonIn(list(el), 'conversations.members.change.Read')).toBe(document.activeElement);
  });

  it('keeps the focus on the button while it waits and after a failure', async () => {
    const answer = new Subject<ConversationMember>();
    const fake = api();
    fake.setMemberPermission.mockReturnValue(answer);
    const { el, press, settle } = await open(fake);
    const button = list(el).querySelector<HTMLElement>('.permission')!;
    button.focus();
    await press('conversations.members.change.ReadAndWrite');
    expectFocusWaitsOn('conversations.members.change.ReadAndWrite');

    answer.error({ status: 503, code: 'unexpected', title: '' });
    await settle();
    expect(document.activeElement).toBe(button);
  });

  it('removes a member only when it is confirmed, and moves the focus to what is left', async () => {
    const fake = api();
    const { el, settle } = await open(fake);
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(false);
    const remove = () => buttonIn(list(el), 'common.remove')!;
    remove().click();
    await settle();
    expect(fake.removeMember).not.toHaveBeenCalled();

    ask.mockResolvedValue(true);
    remove().focus();
    remove().click();
    await settle();
    expect(fake.removeMember).toHaveBeenCalledExactlyOnceWith('c1', 'u5');
    expect(list(el).querySelector('li')).toBeNull();
    expect(document.activeElement).toBe(list(el).querySelector('.add'));
  });

  it('says that a member was removed by someone else, and shows who is left', async () => {
    const fake = api();
    fake.setMemberPermission.mockImplementation(() => {
      fake.stored.conversation = { ...fake.stored.conversation, members: [] };
      return throwError(() => ({
        status: 404,
        code: 'conversations.members.not_found',
        title: '',
      }));
    });
    const { el, press } = await open(fake);
    await press('conversations.members.change.ReadAndWrite');
    expect(list(el).querySelector('[role="alert"]')!.textContent).toBe(
      'conversations.errors.members.not_found',
    );
    expect(list(el).querySelector('li')).toBeNull();
  });

  it('shows a guardian the lines among the messages by time, and no way to change the members', async () => {
    const { el } = await render(ConversationPage, {
      permissions: [CP.myChildrenView],
      userId: 'u1',
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, lines: [omarAdded, omarRemoved] }),
        myChildren: () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]),
      },
    });
    const entries = [...el.querySelectorAll('.messages > li')].map((li) => li.textContent!);
    expect(entries).toHaveLength(4);
    expect(entries[0]).toContain('How can I help at home?');
    expect(entries[1]).toContain('conversations.members.lines.MemberAdded');
    expect(entries[1]).toContain('20/12/2026 12:00');
    expect(entries[2]).toContain('Read together every day.');
    expect(entries[3]).toContain('conversations.members.lines.MemberRemoved');
    expect(list(el)).toBeNull();
  });

  it('shows a line as soon as it is told, and tells it to a screen reader', async () => {
    const fake = api([]);
    const { el, live, fixture } = await open(fake);
    vi.useFakeTimers();
    fake.stored.conversation = {
      ...fake.stored.conversation,
      members: [omar],
      lines: [{ ...omarAdded, by: { userId: 'head', fullName: 'هند', fullNameEn: 'Hind' } }],
    };
    live.send(membersChanged);
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();
    expect(el.querySelectorAll('.messages > li')).toHaveLength(3);
    expect(list(el).textContent).toContain('Omar Ali');
    await vi.advanceTimersByTimeAsync(200);
    expect(document.querySelector('.cdk-live-announcer-element')!.textContent).toBe(
      'conversations.members.lines.MemberAdded',
    );
  });

  it('shows a member who only reads nothing that is meant for Supervisors', async () => {
    const [question, reply] = conversation.messages;
    const { el } = await render(ConversationPage, {
      userId: 'u5',
      roles: ['teacher'],
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            canClose: undefined,
            canWrite: false,
            canManageMembers: false,
            members: null,
            lines: [omarAdded],
            messages: [
              question,
              reply,
              { ...reply, id: 'm3', author: omar.user, authorRole: 'CareTeamMember' },
            ],
          }),
      },
    });
    expect([...el.querySelectorAll('button, a')].map((b) => b.textContent!.trim())).toEqual([
      'nav.addedConversations',
      'conversations.conversation.refresh',
    ]);
    expect(el.querySelector('form, app-member-list, app-presence-list, .read')).toBeNull();
    expect(el.textContent).toContain('conversations.errors.conversations.read_only');
    expect([...el.querySelectorAll('.messages > li')].at(-1)!.textContent).toContain(
      'conversations.roles.CareTeamMember',
    );
  });

  it('lets a member who may write reply, and edit and delete their own messages only', async () => {
    const own = {
      ...conversation.messages[1],
      id: 'm3',
      author: omar.user,
      authorRole: 'CareTeamMember' as const,
    };
    const { el } = await render(ConversationPage, {
      userId: 'u5',
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, messages: [...conversation.messages, own] }),
      },
    });
    expect(el.querySelector('#reply')).not.toBeNull();
    const canEdit = [...el.querySelectorAll('.messages > li')].map(
      (li) => !!li.querySelector('.edit'),
    );
    expect(canEdit).toEqual([false, false, true]);
  });

  it('leads a member who was removed to the not-found page at the next read', async () => {
    let isMember = true;
    const { live } = await render(ConversationPage, {
      userId: 'u5',
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          isMember
            ? of({ ...conversation, canWrite: false })
            : throwError(() => ({
                status: 404,
                code: 'conversations.conversations.not_found',
                title: '',
              })),
      },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    vi.useFakeTimers();
    isMember = false;
    live.send(membersChanged);
    await vi.advanceTimersByTimeAsync(300);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/not-found', { skipLocationChange: true });
  });
});
