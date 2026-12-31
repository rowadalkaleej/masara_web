import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService, NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';
import { ConversationDetails, ConversationMessage } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { buttonIn, conversation, fileOf, render } from '../testing';
import { ConversationPage } from './conversation';

const answer: ConversationMessage = {
  id: 'm3',
  author: { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' },
  authorRole: 'Guardian',
  text: 'Thank you.',
  sentAt: '2026-12-22T09:00:00Z',
  state: 'Normal',
  editedAt: null,
  attachments: [],
};

const unavailable = { status: 503, code: 'unexpected', title: '' };

describe('ConversationPage', () => {
  const asGuardian = {
    permissions: [CP.myChildrenView],
    inputs: { id: 'c1' },
  };
  const myChildren = () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]);

  it('draws grey lines until the conversation is read', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => NEVER, myChildren },
    });
    expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('shows each message in order with its author, role and time', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(conversation), myChildren },
    });

    expect(el.querySelector('h1')!.textContent).toBe('Homework help');
    expect(el.textContent).toContain('Layan Ahmed');
    const messages = [...el.querySelectorAll('.messages > li')].map((m) => m.textContent!);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain('Ahmed Ali');
    expect(messages[0]).toContain('conversations.roles.Guardian');
    expect(messages[0]).toContain('20/12/2026 10:00');
    expect(messages[0]).toContain('How can I help at home?');
    // No English name: the Arabic one is shown.
    expect(messages[1]).toContain('سارة خالد');
    expect(messages[1]).toContain('conversations.roles.Supervisor');
    expect(messages[1]).toContain('21/12/2026 11:30');
  });

  it('isolates the direction of the title, the names and the messages', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of({ ...conversation, title: 'Can he come?' }), myChildren },
    });

    expect(el.querySelector('h1 > bdi')?.textContent).toBe('Can he come?');
    expect(el.querySelector('app-page-header p > bdi')?.textContent).toBe('Layan Ahmed');
    expect([...el.querySelectorAll('.messages .by bdi')].map((b) => b.textContent)).toEqual([
      'Ahmed Ali',
      'سارة خالد',
    ]);
    expect(el.querySelectorAll('.messages .text[dir="auto"]')).toHaveLength(2);
  });

  it('tells a guardian whether it waits for them or for the Supervisor', async () => {
    const waitingForSupervisor: ConversationDetails = {
      ...conversation,
      id: 'c2',
      status: 'WaitingForSupervisor',
    };
    const { el, fixture, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: (id: string) => of(id === 'c1' ? conversation : waitingForSupervisor),
        myChildren,
      },
    });
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForGuardian');

    fixture.componentRef.setInput('id', 'c2');
    await settle();
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForSupervisor');
  });

  it('shows a guardian nothing about overdue or the response time, and no way to close it', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of({ ...conversation, status: 'WaitingForSupervisor' }),
        myChildren,
      },
    });
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForSupervisor');
    expect(el.textContent).not.toMatch(/overdue|response.?time/i);
    expect(buttonIn(el, 'conversations.close.action')).toBeUndefined();
  });

  it('words the status for staff to a Supervisor, even one with children of their own', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of(conversation),
        myChildren: () => of([{ studentId: 'other', fullNameAr: '', fullNameEn: null }]),
      },
    });
    expect(el.textContent).toContain('conversations.status.staff.WaitingForGuardian');
  });

  it("reads one's own child's conversation as a guardian in the Staff portal too", async () => {
    const { el } = await render(ConversationPage, {
      // The permissions of that portal are those of the staff roles.
      permissions: [CP.studentsView],
      isGuardian: true,
      inputs: { id: 'c1' },
      api: { conversation: () => of(conversation), myChildren },
    });
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForGuardian');
  });

  it("takes part in one's own child's conversation as staff while the Guardian portal is closed, and as a guardian again after", async () => {
    let isClosed = true;
    const refusal = { status: 403, code: 'identity.guardian_portal.closed', title: '' };
    const { el, press } = await render(ConversationPage, {
      permissions: [CP.studentsView],
      isGuardian: true,
      hasBothPortals: true,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of(conversation),
        myChildren: () => (isClosed ? throwError(() => refusal) : myChildren()),
      },
    });
    expect(el.textContent).toContain('conversations.status.staff.WaitingForGuardian');
    isClosed = false;
    await press('conversations.conversation.refresh');
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForGuardian');
  });

  it('turns to the side of the staff when the Guardian portal closes while it is open, and stays there when the next answer fails', async () => {
    const refusal = { status: 403, code: 'identity.guardian_portal.closed', title: '' };
    const childrenAsked = vi
      .fn(myChildren)
      .mockReturnValueOnce(myChildren())
      .mockReturnValueOnce(throwError(() => unavailable))
      .mockReturnValueOnce(throwError(() => refusal))
      .mockReturnValueOnce(throwError(() => unavailable));
    const { el, press } = await render(ConversationPage, {
      permissions: [CP.studentsView],
      isGuardian: true,
      hasBothPortals: true,
      inputs: { id: 'c1' },
      api: { conversation: () => of(conversation), myChildren: childrenAsked },
    });
    const sides = ['guardian', 'guardian', 'staff', 'staff', 'guardian'];
    for (const [i, side] of sides.entries()) {
      if (i) await press('conversations.conversation.refresh');
      expect(el.textContent).toContain(`conversations.status.${side}.WaitingForGuardian`);
    }
  });

  it('sends a reply once, empties the box and shows the new message', async () => {
    const sent = new Subject<ConversationMessage>();
    const reply = vi.fn(() => sent);
    let stored = conversation;
    const { el, type, submit, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(stored), myChildren, reply },
    });
    type('#reply', ' Thank you. ');
    await submit();
    await submit();
    expect(reply).toHaveBeenCalledExactlyOnceWith('c1', 'Thank you.', []);

    stored = {
      ...conversation,
      status: 'WaitingForSupervisor',
      messages: [...conversation.messages, answer],
    };
    sent.next(answer);
    sent.complete();
    await settle();

    const messages = el.querySelectorAll('.messages > li');
    expect(messages).toHaveLength(3);
    expect(messages[2].textContent).toContain('Thank you.');
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForSupervisor');
  });

  it('does not send a blank reply', async () => {
    const reply = vi.fn();
    const { el, type, submit } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(conversation), myChildren, reply },
    });
    type('#reply', '  ');
    await submit();

    expect(el.textContent).toContain('validation.required');
    expect(reply).not.toHaveBeenCalled();
  });

  it('shows messages written meanwhile on refresh, keeping a half-written reply', async () => {
    let stored = conversation;
    const { el, type, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(stored), myChildren },
    });
    type('#reply', 'Half');
    stored = { ...conversation, messages: [...conversation.messages, answer] };
    el.querySelector<HTMLButtonElement>('app-page-header button')!.click();
    await settle();

    expect(el.querySelectorAll('.messages > li')).toHaveLength(3);
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('Half');
  });

  it('names no side while it cannot tell which one the reader is on', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of(conversation),
        myChildren: () => throwError(() => unavailable),
      },
    });

    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.textContent).not.toContain('conversations.status.');
  });

  it.each(['refresh', 'reply'])('asks for the side again on %s, until it is known', async (by) => {
    const childrenAsked = vi
      .fn(myChildren)
      .mockReturnValueOnce(throwError(() => unavailable))
      .mockReturnValueOnce(throwError(() => unavailable));
    const { el, type, submit, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of(conversation),
        myChildren: childrenAsked,
        reply: () => of(answer),
      },
    });
    const again = async () => {
      if (by === 'reply') {
        type('#reply', 'Thank you.');
        await submit();
      } else {
        el.querySelector<HTMLButtonElement>('app-page-header button')!.click();
        await settle();
      }
    };
    await again();
    expect(childrenAsked).toHaveBeenCalledTimes(2);
    expect(el.textContent).not.toContain('conversations.status.');

    await again();
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForGuardian');

    await again();
    expect(childrenAsked).toHaveBeenCalledTimes(3);
  });

  it('lets another conversation be answered while a reply to the first is still being sent', async () => {
    const first = new Subject<ConversationMessage>();
    const second = new Subject<ConversationMessage>();
    const reply = vi.fn((id: string) => (id === 'c1' ? first : second));
    const { el, fixture, type, submit, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: (id: string) => of({ ...conversation, id }), myChildren, reply },
    });
    const waits = () =>
      el.querySelector('button[type="submit"]')!.getAttribute('aria-disabled') === 'true';
    type('#reply', 'To the first');
    await submit();
    expect(waits()).toBe(true);

    fixture.componentRef.setInput('id', 'c2');
    await settle();
    expect(waits()).toBe(false);
    expect(el.querySelector('form')!.classList).not.toContain('ng-submitted');
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('');

    type('#reply', 'To the second');
    await submit();
    expect(reply).toHaveBeenLastCalledWith('c2', 'To the second', []);

    // The first reply arriving changes nothing here: the second is still on its way.
    first.next(answer);
    first.complete();
    await settle();
    expect(waits()).toBe(true);
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('To the second');
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
  });

  it('keeps the conversation and says so when a refresh fails, until one succeeds', async () => {
    let answered = of(conversation);
    const { el, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => answered, myChildren },
    });
    const refresh = async () => {
      el.querySelector<HTMLButtonElement>('app-page-header button')!.click();
      await settle();
    };
    answered = throwError(() => unavailable);
    await refresh();
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.querySelector('[role="alert"]')!.textContent).toContain(
      'conversations.conversation.failed',
    );

    answered = of(conversation);
    await refresh();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the new reply and an error when the refresh after it fails', async () => {
    let answered = of(conversation);
    const { el, type, submit } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => answered, myChildren, reply: () => of(answer) },
    });
    answered = throwError(() => unavailable);
    type('#reply', 'Thank you.');
    await submit();

    expect(el.querySelectorAll('.messages > li')).toHaveLength(3);
    expect(el.querySelector('[role="alert"]')!.textContent).toContain(
      'conversations.conversation.failed',
    );
  });

  it('shows a reply once when a refresh brought it before its answer came', async () => {
    const sent = new Subject<ConversationMessage>();
    let answered = of(conversation);
    const { el, type, submit, press, settle } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => answered, myChildren, reply: () => sent },
    });
    type('#reply', 'Thank you.');
    await submit();
    answered = of({ ...conversation, messages: [...conversation.messages, { ...answer }] });
    await press('conversations.conversation.refresh');
    expect(el.querySelectorAll('.messages > li')).toHaveLength(3);

    answered = throwError(() => unavailable);
    sent.next(answer);
    await settle();
    expect(el.querySelectorAll('.messages > li')).toHaveLength(3);
  });

  it('lets a guardian who did not open it read every message and reply', async () => {
    const fromMother: ConversationMessage = {
      ...answer,
      author: { userId: 'u3', fullName: 'هند سالم', fullNameEn: 'Hind Salem' },
    };
    const reply = vi.fn(() => of(fromMother));
    let stored = conversation;
    const { el, type, submit } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(stored), myChildren, reply },
      providers: [
        {
          provide: AuthService,
          useValue: {
            hasPermission: () => true,
            isGuardian: () => true,
            hasBothPortals: () => false,
            portal: () => 'guardian',
            user: () => ({ id: 'u3' }),
          },
        },
      ],
    });
    expect(conversation.openedBy!.userId).not.toBe('u3');
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.textContent).toContain('conversations.status.guardian.WaitingForGuardian');

    stored = { ...conversation, messages: [...conversation.messages, fromMother] };
    type('#reply', 'Thank you.');
    await submit();
    expect(reply).toHaveBeenCalledExactlyOnceWith('c1', 'Thank you.', []);
    expect(el.querySelectorAll('.messages > li')[2].textContent).toContain('Hind Salem');
  });

  it('replies with files only, then empties the picker and its messages', async () => {
    const reply = vi.fn(() => of(answer));
    const { el, submit, pick } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(conversation), myChildren, reply },
    });
    const photo = fileOf('homework.png', 'image/png');
    await pick(photo, fileOf('letter.docx', 'application/msword'));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(1);
    expect(el.textContent).toContain('conversations.files.refused.type');
    await submit();

    expect(reply).toHaveBeenCalledExactlyOnceWith('c1', '', [photo]);
    expect(el.querySelector('app-attachment-picker li')).toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows the API's refusal of a file in a reply", async () => {
    const refusal = { status: 400, code: 'conversations.attachments.type', title: '' };
    const { el, submit, pick } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of(conversation),
        myChildren,
        reply: () => throwError(() => refusal),
      },
    });
    await pick(fileOf('homework.png', 'image/png'));
    await submit();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain(
      'conversations.errors.attachments.type',
    );
  });

  it("says at the reply box that the student's branch is inactive, keeps the draft and stays on the page", async () => {
    const refusal = { status: 409, code: 'conversations.questions.branch_inactive', title: '' };
    const { el, type, submit } = await render(ConversationPage, {
      ...asGuardian,
      api: {
        conversation: () => of(conversation),
        myChildren,
        reply: () => throwError(() => refusal),
      },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    type('#reply', 'Thank you.');
    await submit();

    expect(el.querySelector('form [role="alert"]')!.textContent).toBe(
      'conversations.errors.questions.branch_inactive',
    );
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('Thank you.');
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(navigate).not.toHaveBeenCalled();
  });

  describe('closing', () => {
    const CLOSE = 'conversations.close.action';

    async function open(
      options: {
        stored?: Partial<ConversationDetails>;
        close?: () => Observable<void>;
        confirmed?: boolean;
      } = {},
    ) {
      const shown: { stored: ConversationDetails } = {
        stored: { ...conversation, canClose: true, ...options.stored },
      };
      const load = vi.fn((id: string) => of({ ...shown.stored, id }));
      const close = vi.fn(options.close ?? (() => of(undefined)));
      const ask = vi.fn(async () => options.confirmed ?? true);
      const screen = await render(ConversationPage, {
        permissions: [CP.studentsView],
        inputs: { id: 'c1' },
        api: { conversation: load, close },
        providers: [{ provide: ConfirmService, useValue: { ask } }],
      });
      load.mockClear();
      return { ...screen, shown, load, close, ask };
    }

    it('is offered when the API says so, and not as the main action', async () => {
      const { el } = await open();
      expect(buttonIn(el.querySelector('app-page-header')!, CLOSE)!.classList).toContain(
        'mat-mdc-outlined-button',
      );
    });

    it.each([
      ['is closed already', false],
      ['may not be closed by the reader', undefined],
    ])('is not offered when it %s', async (_, canClose) => {
      const { el } = await open({ stored: { canClose } });
      expect(buttonIn(el, CLOSE)).toBeUndefined();
    });

    it('closes after a confirmation and reads the conversation again', async () => {
      const { el, shown, load, close, ask, press } = await open();
      shown.stored = { ...shown.stored, status: 'Closed', canClose: false };
      buttonIn(el, CLOSE)!.focus();
      await press(CLOSE);

      expect(ask).toHaveBeenCalledExactlyOnceWith({
        titleKey: 'conversations.close.title',
        messageKey: 'conversations.close.message',
        acceptKey: CLOSE,
      });
      expect(close).toHaveBeenCalledExactlyOnceWith('c1');
      expect(load).toHaveBeenCalledTimes(1);
      expect(el.querySelector('app-conversation-status')!.textContent).toContain('staff.Closed');
      expect(buttonIn(el, CLOSE)).toBeUndefined();
      expect(TestBed.inject(NotificationService).notifications().at(-1)!.messageKey).toBe(
        'conversations.close.done',
      );
      // The button that had the focus is gone.
      expect(document.activeElement).toBe(buttonIn(el, 'conversations.conversation.refresh'));
    });

    it('closes nothing when the confirmation is refused', async () => {
      const { close, load, press } = await open({ confirmed: false });
      await press(CLOSE);
      expect(close).not.toHaveBeenCalled();
      expect(load).not.toHaveBeenCalled();
    });

    it('cannot be asked for twice while it is on its way', async () => {
      const { el, close, press } = await open({ close: () => new Subject<void>() });
      await press(CLOSE);
      expect((buttonIn(el, CLOSE) as HTMLButtonElement).disabled).toBe(true);
      expect(close).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        403,
        'conversations.conversations.closing_not_allowed',
        'conversations.errors.conversations.closing_not_allowed',
      ],
      [503, 'unexpected', 'errors.unavailable'],
    ])('says why it was not closed (%i), until it is refreshed', async (status, code, key) => {
      const { el, press } = await open({
        close: () => throwError(() => ({ status, code, title: '' })),
      });
      await press(CLOSE);
      expect(el.querySelector('[role="alert"]')!.textContent!.trim()).toBe(key);
      expect((buttonIn(el, CLOSE) as HTMLButtonElement).disabled).toBe(false);

      await press('conversations.conversation.refresh');
      expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    it('shows the not-found page when the conversation is no longer there for them', async () => {
      const code = 'conversations.conversations.not_found';
      const { el, press } = await open({
        close: () => throwError(() => ({ status: 404, code, title: '' })),
      });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      await press(CLOSE);
      expect(navigate).toHaveBeenCalledExactlyOnceWith('/not-found', { skipLocationChange: true });
      expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    describe('the focus', () => {
      /** Closes from the Close button; a browser takes the focus away from it once it is disabled. */
      async function closeFromButton() {
        const answered = new Subject<void>();
        const screen = await open({ close: () => answered });
        const { el, press, settle } = screen;
        const button = buttonIn(el, CLOSE)!;
        button.focus();
        await press(CLOSE);
        button.blur();
        return {
          ...screen,
          box: el.querySelector<HTMLTextAreaElement>('#reply')!,
          succeed: async () => {
            answered.next();
            await settle();
          },
          fail: async () => {
            answered.error(unavailable);
            await settle();
          },
        };
      }

      it('goes to Refresh when it was lost with the button', async () => {
        const { el, succeed } = await closeFromButton();
        await succeed();
        expect(document.activeElement).toBe(buttonIn(el, 'conversations.conversation.refresh'));
      });

      it('goes to Refresh when it is still on the button', async () => {
        const answered = new Subject<void>();
        const { el, press, settle } = await open({ close: () => answered });
        buttonIn(el, CLOSE)!.focus();
        await press(CLOSE);
        expect(document.activeElement).toBe(buttonIn(el, CLOSE));
        answered.next();
        await settle();
        expect(document.activeElement).toBe(buttonIn(el, 'conversations.conversation.refresh'));
      });

      it('returns to the button once it can be pressed again after a failure', async () => {
        const { el, fail } = await closeFromButton();
        await fail();
        const button = buttonIn(el, CLOSE) as HTMLButtonElement;
        expect(button.disabled).toBe(false);
        expect(document.activeElement).toBe(button);
      });

      it.each(['succeed', 'fail'] as const)(
        'stays in the reply box the person went to meanwhile (%s)',
        async (outcome) => {
          const { box, ...screen } = await closeFromButton();
          box.focus();
          await screen[outcome]();
          expect(document.activeElement).toBe(box);
        },
      );
    });

    it('leaves another conversation alone that was opened meanwhile', async () => {
      const answered = new Subject<void>();
      const { el, fixture, load, press, settle } = await open({ close: () => answered });
      await press(CLOSE);
      fixture.componentRef.setInput('id', 'c2');
      await settle();
      expect((buttonIn(el, CLOSE) as HTMLButtonElement).disabled).toBe(false);

      load.mockClear();
      answered.error({ status: 403, code: 'x', title: '' });
      await settle();
      expect(el.querySelector('[role="alert"]')).toBeNull();
      expect(load).not.toHaveBeenCalled();
    });
  });

  describe('a closed conversation', () => {
    const REOPENS = 'conversations.conversation.closedReopens';
    const closed: ConversationDetails = { ...conversation, status: 'Closed' };

    it('is still read by a guardian, who is told that writing opens it again', async () => {
      let stored = closed;
      const { el, type, submit } = await render(ConversationPage, {
        ...asGuardian,
        api: { conversation: () => of(stored), myChildren, reply: () => of(answer) },
      });
      expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
      expect(el.textContent).toContain('conversations.status.guardian.Closed');
      expect(el.querySelector('form')!.textContent).toContain(REOPENS);

      stored = { ...conversation, status: 'WaitingForSupervisor' };
      type('#reply', 'Thank you.');
      await submit();
      expect(el.textContent).toContain('conversations.status.guardian.WaitingForSupervisor');
      expect(el.textContent).not.toContain(REOPENS);
    });

    it('is still written in by a Supervisor, who is not told that it opens again', async () => {
      const { el } = await render(ConversationPage, {
        permissions: [CP.studentsView],
        inputs: { id: 'c1' },
        api: { conversation: () => of({ ...closed, canClose: false }) },
      });
      expect(el.textContent).toContain('conversations.status.staff.Closed');
      expect(el.querySelector('#reply')).not.toBeNull();
      expect(el.textContent).not.toContain(REOPENS);
    });
  });

  it('has no reply box for someone who only reads, and offers them the audit', async () => {
    const { el } = await render(ConversationPage, {
      permissions: [],
      inputs: { id: 'c1' },
      api: { conversation: () => of({ ...conversation, canWrite: false, canReadAudit: true }) },
    });
    expect(el.querySelectorAll('.messages > li')).toHaveLength(2);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('conversations.errors.conversations.read_only');
    expect(el.querySelector('[href="/conversations/c1/audit"]')).not.toBeNull();
    expect(el.querySelector('app-presence-list')).toBeNull();
  });

  it('shows the not-found page for a conversation the user takes no part in', async () => {
    await render(ConversationPage, {
      inputs: { id: 'c1' },
      api: { conversation: () => throwError(() => ({ status: 404, code: 'x', title: '' })) },
      providers: [{ provide: Router, useValue: { navigateByUrl: vi.fn() } }],
    });
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/not-found', {
      skipLocationChange: true,
    });
  });
});
