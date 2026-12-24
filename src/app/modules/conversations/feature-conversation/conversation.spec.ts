import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ConversationDetails, ConversationMessage } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { conversation, render } from '../testing';
import { ConversationPage } from './conversation';

const answer: ConversationMessage = {
  id: 'm3',
  author: { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' },
  authorRole: 'Guardian',
  text: 'Thank you.',
  sentAt: '2026-12-22T09:00:00Z',
};

describe('ConversationPage', () => {
  const asGuardian = {
    permissions: [CP.myChildrenView],
    inputs: { id: 'c1' },
  };
  const myChildren = () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]);

  it('shows each message in order with its author, role and time', async () => {
    const { el } = await render(ConversationPage, {
      ...asGuardian,
      api: { conversation: () => of(conversation), myChildren },
    });

    expect(el.querySelector('h1')!.textContent).toBe('Homework help');
    expect(el.textContent).toContain('Layan Ahmed');
    const messages = [...el.querySelectorAll('li')].map((m) => m.textContent!);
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
    expect(reply).toHaveBeenCalledExactlyOnceWith('c1', 'Thank you.');

    stored = {
      ...conversation,
      status: 'WaitingForSupervisor',
      messages: [...conversation.messages, answer],
    };
    sent.next(answer);
    sent.complete();
    await settle();

    const messages = el.querySelectorAll('li');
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

    expect(el.querySelectorAll('li')).toHaveLength(3);
    expect(el.querySelector<HTMLTextAreaElement>('#reply')!.value).toBe('Half');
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
