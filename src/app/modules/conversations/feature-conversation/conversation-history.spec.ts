import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NavBadgesService, NotificationService } from '@core';
import { of, throwError } from 'rxjs';
import { ConversationDetails } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { buttonIn, conversation, intersect, otherStudent, render } from '../testing';
import { ConversationPage } from './conversation';

const HIDE = 'conversations.history.hide.action';
const MOVE = 'conversations.history.move.action';
const AUDIT = 'conversations.audit.open';
const CLOSE = 'conversations.close.action';
const REFRESH = 'conversations.conversation.refresh';
const refusal = (status: number, code: string, errors?: unknown) =>
  throwError(() => ({ status, code, title: '', errors }));

describe('history actions on a conversation', () => {
  /** What the API has, for the Head Supervisor. */
  function api(change: Partial<ConversationDetails> = {}) {
    const stored = { conversation: { ...conversation, canActOnHistory: true, ...change } };
    return {
      stored,
      conversation: vi.fn<(...args: unknown[]) => unknown>(() => of(stored.conversation)),
      hideConversation: vi.fn<(...args: unknown[]) => unknown>(() => {
        stored.conversation = { ...stored.conversation, isHidden: true };
        return of(undefined);
      }),
      moveCandidates: vi.fn<(...args: unknown[]) => unknown>(() => of([otherStudent])),
      moveConversation: vi.fn<(...args: unknown[]) => unknown>(() => {
        stored.conversation = { ...stored.conversation, student: otherStudent };
        return of(undefined);
      }),
    };
  }
  const open = async (fake: ReturnType<typeof api>, { isPhone = false } = {}) => {
    const screen = await render(ConversationPage, {
      userId: 'head',
      inputs: { id: 'c1' },
      api: fake,
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: isPhone }) },
        },
      ],
    });
    document.body.append(screen.el);
    const { settle } = screen;
    return {
      ...screen,
      /** Opens the dialog of this action, from the keyboard. */
      openDialog: async (action: string) => {
        buttonIn(screen.el, action)!.focus();
        await screen.press(action);
        return vi.waitFor(() => {
          const found = document.querySelector<HTMLElement>('mat-dialog-container');
          expect(found).not.toBeNull();
          return found!;
        });
      },
      closed: () =>
        vi.waitFor(async () => {
          await settle();
          expect(document.querySelector('mat-dialog-container')).toBeNull();
        }),
      choose: async (box: HTMLElement) => {
        box.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
        await settle();
        const option = document.querySelector<HTMLElement>('mat-option')!;
        const text = option.textContent!.trim();
        option.click();
        await settle();
        return text;
      },
    };
  };
  const write = (box: HTMLElement, reason: string) => {
    const field = box.querySelector('textarea')!;
    field.value = reason;
    field.dispatchEvent(new Event('input'));
  };
  const submit = (box: HTMLElement) => box.querySelector<HTMLElement>('[type="submit"]')!;

  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('offers them only to whom the API lets act on the history', async () => {
    const { el } = await open(api({ canActOnHistory: false, canManageMembers: true }));
    expect(buttonIn(el, HIDE)).toBeUndefined();
    expect(buttonIn(el, MOVE)).toBeUndefined();
  });

  it('does not offer to move a question that a Supervisor started', async () => {
    const [question, answer] = conversation.messages;
    const { el } = await open(api({ messages: [answer, question] }));
    expect(buttonIn(el, HIDE)).toBeDefined();
    expect(buttonIn(el, MOVE)).toBeUndefined();
  });

  it('marks a hidden conversation, which can be neither hidden again nor moved', async () => {
    const { el } = await open(api({ isHidden: true, canReadAudit: true }));
    expect(el.textContent).toContain('conversations.history.hidden.label');
    // It waits for nobody any more.
    expect(el.textContent).not.toContain('conversations.status.');
    expect(buttonIn(el, HIDE)).toBeUndefined();
    expect(buttonIn(el, MOVE)).toBeUndefined();
    expect(buttonIn(el, 'conversations.audit.open')).toBeDefined();
  });

  it('hides the conversation with a reason, and not without one', async () => {
    const fake = api();
    const { el, settle, openDialog, closed } = await open(fake);
    expect(el.textContent).not.toContain('conversations.history.hidden.label');
    const success = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const count = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    const box = await openDialog(HIDE);
    expect(box.querySelector('app-list-select')).toBeNull();

    for (const reason of ['', '   ', 'x'.repeat(501)]) {
      write(box, reason);
      submit(box).click();
      await settle();
      expect(box.querySelector('.error')).not.toBeNull();
    }
    expect(fake.hideConversation).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();

    write(box, ' Written by mistake ');
    submit(box).click();
    await closed();
    expect(fake.hideConversation).toHaveBeenCalledExactlyOnceWith('c1', 'Written by mistake');
    expect(success).toHaveBeenCalledTimes(1);
    // It waits for nobody any more.
    expect(count).toHaveBeenCalledExactlyOnceWith(true);
    expect(el.textContent).toContain('conversations.history.hidden.label');
    expect(buttonIn(el, HIDE)).toBeUndefined();
    expect(document.activeElement).toBe(el.querySelector('.refresh'));
  });

  it('moves the conversation to one of the students it can be moved to, with a reason', async () => {
    const fake = api();
    const { el, settle, openDialog, closed, choose } = await open(fake);
    const count = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    const box = await openDialog(MOVE);
    expect(fake.moveCandidates).toHaveBeenCalledExactlyOnceWith('c1');

    submit(box).click();
    await settle();
    expect(box.querySelectorAll('.error')).toHaveLength(2);
    expect(await choose(box)).toBe('Yousef Ahmed');
    submit(box).click();
    await settle();
    expect(box.querySelectorAll('.error')).toHaveLength(1);
    expect(fake.moveConversation).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();

    write(box, 'Opened on the wrong child');
    submit(box).click();
    await closed();
    expect(count).toHaveBeenCalledExactlyOnceWith(true);
    expect(fake.moveConversation).toHaveBeenCalledExactlyOnceWith(
      'c1',
      's2',
      'Opened on the wrong child',
    );
    expect(el.querySelector('app-page-header')!.textContent).toContain('Yousef Ahmed');
    expect(document.activeElement).toBe(el.querySelector('.refresh'));
  });

  it('says that there is no student it can be moved to', async () => {
    const fake = api();
    fake.moveCandidates.mockReturnValue(of([]));
    const { openDialog } = await open(fake);
    const box = await openDialog(MOVE);
    expect(box.textContent).toContain('conversations.history.move.none');
  });

  it('keeps the reason when the student can no longer be chosen, and offers those who can', async () => {
    const fake = api();
    fake.moveConversation.mockReturnValue(
      refusal(409, 'conversations.history.student_not_allowed'),
    );
    const { settle, openDialog, choose } = await open(fake);
    const box = await openDialog(MOVE);
    await choose(box);
    write(box, 'Wrong child');
    fake.moveCandidates.mockReturnValue(of([]));
    submit(box).click();
    await settle();
    expect(box.querySelector('.alert')!.textContent).toBe(
      'conversations.errors.history.student_not_allowed',
    );
    expect(box.textContent).toContain('conversations.history.move.none');
    expect(box.querySelector('textarea')!.value).toBe('Wrong child');
  });

  it('shows what the API says of the reason beside it, and stays open', async () => {
    const fake = api();
    fake.hideConversation.mockReturnValue(
      refusal(400, 'validation.failed', [
        { field: 'reason', code: 'validation.max_length', args: { max: 500 } },
      ]),
    );
    const { settle, openDialog } = await open(fake);
    const box = await openDialog(HIDE);
    write(box, 'Mistake');
    submit(box).click();
    await settle();
    expect(box.querySelector('.error')!.textContent).toBe('validation.max_length');
    expect(box.querySelector('.alert')).toBeNull();
  });

  it('says that somebody else hid it meanwhile, and shows it as it is now', async () => {
    const fake = api();
    fake.hideConversation.mockImplementation(() => {
      fake.stored.conversation = { ...fake.stored.conversation, isHidden: true };
      return refusal(409, 'conversations.history.already_hidden');
    });
    const { el, openDialog, closed } = await open(fake);
    const box = await openDialog(HIDE);
    write(box, 'Mistake');
    submit(box).click();
    await closed();
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(
      'conversations.errors.history.already_hidden',
    );
    expect(el.textContent).toContain('conversations.history.hidden.label');
  });

  it('leads whoever loses it by a hide or a move to the not-found page', async () => {
    const fake = api({ canActOnHistory: false });
    const { live } = await open(fake);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    vi.useFakeTimers();
    fake.conversation.mockReturnValue(refusal(404, 'conversations.conversations.not_found'));
    live.send({ name: 'conversationGone', data: { conversationId: 'c2' } });
    await vi.advanceTimersByTimeAsync(300);
    expect(navigate).not.toHaveBeenCalled();
    live.send({ name: 'conversationGone', data: { conversationId: 'c1' } });
    await vi.advanceTimersByTimeAsync(300);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/not-found', { skipLocationChange: true });
  });

  describe('in the title bar of a phone', () => {
    const textsOf = (elements: Iterable<Element>) =>
      [...elements].map((e) => e.textContent!.trim());
    /** What the Head Supervisor may do with a question. */
    const all = { canReadAudit: true, canClose: true };

    async function openOnAPhone(change: Partial<ConversationDetails>) {
      const screen = await open(api(change), { isPhone: true });
      return {
        ...screen,
        inBar: () =>
          textsOf(screen.el.querySelectorAll('app-page-header [actions] :is(a, button)')),
        inMore: async () => {
          await screen.press('common.more');
          return textsOf(document.querySelectorAll('[mat-menu-item]'));
        },
      };
    }

    it('are not there for a Supervisor, whose three buttons have room', async () => {
      const { inBar } = await openOnAPhone({ ...all, canActOnHistory: false });
      expect(inBar()).toEqual([AUDIT, CLOSE, REFRESH]);
    });

    it('stand in the menu "More", with all but the first', async () => {
      const { inBar, inMore } = await openOnAPhone(all);
      expect(inBar()).toEqual([AUDIT, 'common.more']);
      expect(await inMore()).toEqual([MOVE, HIDE, CLOSE, REFRESH]);
    });

    it('give the focus to "Refresh" once the conversation is hidden, and need no menu any more', async () => {
      const { el, inBar, inMore, settle, closed } = await openOnAPhone(all);
      await inMore();
      const items = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
      items.find((item) => item.textContent!.trim() === HIDE)!.click();
      await settle();
      const box = document.querySelector<HTMLElement>('mat-dialog-container')!;
      write(box, 'Mistake');
      submit(box).click();
      await closed();
      expect(inBar()).toEqual([AUDIT, CLOSE, REFRESH]);
      expect(document.activeElement).toBe(el.querySelector('.refresh'));
    });
  });
});

describe('a conversation about a suspended student', () => {
  it('is read by the staff, who are told why nobody writes', async () => {
    // What the API answers to the Head Supervisor, who could do all of it otherwise.
    const suspended = {
      ...conversation,
      canWrite: false,
      canClose: false,
      canReadAudit: true,
      isStudentSuspended: true,
    };
    const { el } = await render(ConversationPage, {
      userId: 'head',
      inputs: { id: 'c1' },
      api: { conversation: () => of(suspended) },
    });
    for (const action of [
      '.close',
      '.move-conversation',
      '.hide-conversation',
      'app-member-list',
    ]) {
      expect(el.querySelector(action)).toBeNull();
    }
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('conversations.errors.conversations.student_suspended');
    expect(el.textContent).not.toContain('read_only');
  });
});

describe('a conversation about a student who left', () => {
  const asGuardian = { permissions: [CP.myChildrenView], isGuardian: true, inputs: { id: 'c1' } };
  const left = { ...conversation, canWrite: false };
  // The students who left are not among them.
  const myChildren = () => of([]);

  it('is read by the guardian, who is told why they cannot write', async () => {
    const read = vi.fn(() => of(undefined));
    const { el, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(left), myChildren, read },
    });
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('conversations.conversation.studentLeft');
    expect(el.textContent).not.toContain('read_only');
    // Their side is still that of a guardian.
    expect(el.textContent).toContain('conversations.status.guardian.');
    // For their own notifications: the API records no read mark of someone who only reads.
    intersect(el.querySelectorAll('.messages > li')[1], 1);
    await settle();
    expect(read).toHaveBeenCalledExactlyOnceWith('c1', 'm2');
  });

  it('gives no reason to someone who also works in the school, who may read it as staff', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      hasBothPortals: true,
      api: { conversation: () => of(left), myChildren },
    });
    expect(el.textContent).not.toContain('conversations.conversation.studentLeft');
    expect(el.textContent).toContain('conversations.errors.conversations.read_only');
  });
});
