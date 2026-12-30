import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NewActivityRequest } from '@modules/conversations/feature-activity-request/new-activity-request';
import { ConversationAudit } from '@modules/conversations/feature-audit/conversation-audit';
import { BranchInbox } from '@modules/conversations/feature-branch-inbox/branch-inbox';
import { ResponseTimeDialog } from '@modules/conversations/feature-branch-inbox/response-time-dialog';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { AddMemberDialog } from '@modules/conversations/feature-conversation/add-member-dialog';
import { AddedConversations } from '@modules/conversations/feature-added-conversations/added-conversations';
import { NewConversation } from '@modules/conversations/feature-new-conversation/new-conversation';
import { AskQuestion } from '@modules/conversations/feature-my-conversations/ask-question';
import {
  activityOffer,
  activityRequest,
  auditEntries,
  buttonIn,
  conversation,
  descriptionOf,
  fileOf,
  historyEntries,
  item,
  omar,
  omarAdded,
  omarRemoved,
  pageOf,
  photo,
  render,
  report,
  student,
  stubObjectUrls,
} from '@modules/conversations/testing';
import { of, throwError } from 'rxjs';
import conversations from '../../public/i18n/conversations/en.json';
import root from '../../public/i18n/en.json';

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('conversations screens in English, with the real translations', () => {
  const english = { language: 'en' as const, translations: { ...root, conversations } };
  const layan = { studentId: 's1', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan Ahmed' };

  function expectEnglish(el: HTMLElement) {
    expect(document.documentElement.dir).toBe('ltr');
    // A key without a translation would show as itself.
    expect(el.textContent).not.toMatch(/(conversations|common|table|validation)\.\w/);
    // A parameter the screen does not give would leave a gap or its braces.
    expect(el.textContent).not.toMatch(/\{\{|undefined| MB MB|than {2}/);
  }

  it('shows a Supervisor who is online, who read and who is typing', async () => {
    const at = '2026-12-22T09:00:00Z';
    const ahmed = { userId: 'u1', name: 'أحمد علي', nameEn: 'Ahmed Ali' };
    const hind = { userId: 'u3', name: 'هند سالم', nameEn: 'Hind Salem' };
    const [question, answer] = conversation.messages;
    const { el, live, settle } = await render(ConversationPage, {
      ...english,
      userId: 'u2',
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            presence: [
              { ...ahmed, isOnline: true, lastSeenAt: null },
              { ...hind, isOnline: false, lastSeenAt: at },
              {
                userId: 'u4',
                name: 'Noura Fahad',
                nameEn: null,
                isOnline: false,
                lastSeenAt: null,
              },
            ],
            messages: [question, { ...answer, readBy: [{ ...ahmed, readAt: at }] }],
          }),
      },
    });
    const typing = { conversationId: 'c1', role: 'Guardian' as const, forSeconds: 60 };
    const line = () =>
      el
        .querySelector('app-typing-line')!
        .textContent!.replace(/[\u2068\u2069]/g, '')
        .trim();
    live.send({ name: 'typing', data: { ...typing, ...ahmed } });
    await settle();
    expect(line()).toBe('Typing: Ahmed Ali');
    live.send({ name: 'typing', data: { ...typing, ...hind } });
    await settle();
    expect(line()).toBe('Typing: Ahmed Ali and Hind Salem');

    expectEnglish(el);
    const people = [...el.querySelectorAll('app-presence-list p')].map((p) => p.textContent);
    expect(people[0]).toMatch(/Ahmed Ali\s*Online now/);
    expect(people[1]).toMatch(/Hind Salem\s*Last seen\s*22\/12\/2026 12:00/);
    expect(people[2]).toMatch(/Noura Fahad\s*Not seen yet/);
    expect(el.querySelector('.read')!.textContent).toMatch(
      /Read by .Ahmed Ali.\s*22\/12\/2026 12:00/,
    );
  });

  it('tells a guardian of a new message, of the Supervisor who is typing, and of the connection', async () => {
    let stored = conversation;
    const { el, live, settle } = await render(ConversationPage, {
      ...english,
      userId: 'u1',
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: { conversation: () => of(stored), myChildren: () => of([layan]) },
    });
    live.send({
      name: 'typing',
      data: { conversationId: 'c1', role: 'Supervisor', forSeconds: 60 },
    });
    live.problem.set('down');
    await settle();
    expect(el.querySelector('app-typing-line')!.textContent!.trim()).toBe(
      'The Supervisor is typing',
    );
    expect(el.querySelector('app-live-notice')!.textContent!.trim()).toBe(
      'New messages may not appear right away.',
    );
    live.problem.set('elsewhere');
    await settle();
    expect(el.querySelector('app-live-notice')!.textContent).toContain(
      'Live updates continue in another window.',
    );
    expect(buttonIn(el, 'Continue here')).toBeDefined();

    // Everything is below a screen without height.
    const height = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(0);
    const add = async (id: string) => {
      const count = stored.messages.length + 1;
      stored = {
        ...stored,
        messages: [...stored.messages, { ...conversation.messages[1], id, text: 'Text' }],
      };
      live.send({
        name: 'messagePosted',
        data: { conversationId: 'c1', messageId: id, lastMessageAt: '2026-12-22T09:00:00Z' },
      });
      await vi.waitFor(async () => {
        await settle();
        expect(el.querySelectorAll('.messages > li')).toHaveLength(count);
      });
    };
    await add('m3');
    expect(buttonIn(el, 'Go to new messages')).toBeDefined();
    await vi.waitFor(() =>
      expect(document.querySelector('.cdk-live-announcer-element')?.textContent).toMatch(
        /New message from .سارة خالد./,
      ),
    );
    await add('m4');
    expect(buttonIn(el, 'Go to new messages')).toBeDefined();
    expectEnglish(el);
    height.mockRestore();
  });

  it('shows a conversation with files, edited, deleted and hidden messages', async () => {
    stubObjectUrls();
    const [mine, theirs] = conversation.messages;
    const gone = { text: null, attachments: [] };
    const { el, press } = await render(ConversationPage, {
      ...english,
      userId: 'u1',
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            canHideMessages: true,
            canReadAudit: true,
            messages: [
              {
                ...mine,
                state: 'Edited',
                editedAt: '2026-12-22T09:00:00Z',
                attachments: [photo, report],
              },
              { ...theirs, id: 'm3', state: 'Deleted', ...gone },
              { ...mine, id: 'm4', state: 'Hidden', ...gone },
            ],
          }),
        myChildren: () => of([layan]),
        attachment: () => of(new Blob()),
      },
    });

    expectEnglish(el);
    expect(el.querySelector('app-conversation-status')!.textContent).toContain(
      'Waiting for your reply',
    );
    const messages = [...el.querySelectorAll<HTMLElement>('.messages > li')];
    expect(messages[0].textContent).toContain('1.5 MB');
    expect(messages[1].textContent).toContain('Message deleted');
    expect(messages[2].textContent).toContain('Hidden message');
    for (const action of ['Open homework.png', 'Download', 'Edit', 'Delete', 'Hide']) {
      expect(buttonIn(messages[0], action), action).toBeDefined();
    }
    await press('Edit');
    expectEnglish(el);
  });

  it.each([
    ['Delete', 'Message deleted', 'The school keeps the text in its record'],
    ['Hide', 'Hidden message', 'The text stays in the audit'],
  ])('says before %s what others see and what is kept', async (action, line, kept) => {
    const { el } = await render(ConversationPage, {
      ...english,
      userId: 'u1',
      inputs: { id: 'c1' },
      api: { conversation: () => of({ ...conversation, canHideMessages: true }) },
    });
    buttonIn(el, action)!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toContain(line);
      return found!;
    });
    expectEnglish(dialog);
    expect(dialog.textContent).toContain(kept);
    expect(dialog.textContent).not.toContain('show it again');
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows the form to ask a question, and why files are refused', async () => {
    const tooLarge = { status: 400, code: 'conversations.attachments.too_large', title: '' };
    const { el, type, pick, submit } = await render(AskQuestion, {
      ...english,
      api: { myChildren: () => of([layan]), ask: () => throwError(() => tooLarge) },
    });
    await submit();
    expectEnglish(el);
    expect(el.textContent).toContain('Up to 5 files');

    await pick(
      fileOf('photo.png', 'image/png', 6 * 1024 * 1024),
      fileOf('film.avi', 'video/x-msvideo'),
      ...Array.from({ length: 6 }, (_, i) => fileOf(`${i}.png`, 'image/png')),
    );
    expectEnglish(el);
    const refused = el.querySelector('app-attachment-picker [role="alert"]')!.textContent;
    expect(refused).toMatch(/photo\.png. was not attached: it is larger than 5 MB/);
    expect(refused).toMatch(/film\.avi. was not attached/);
    expect(refused).toContain(
      'images (PNG, JPEG, WebP), PDF, audio (MP3, M4A, WAV, Ogg, WebM) and video (MP4, MOV, WebM)',
    );
    expect(refused).toContain('at most 5 files');

    type('#question-title', 'Homework help');
    await submit();
    expectEnglish(el);
    expect(el.textContent).toContain('A file is larger than allowed for its kind.');
  });

  it('shows the audit', async () => {
    const { el } = await render(ConversationAudit, {
      ...english,
      inputs: { id: 'c1' },
      api: { audit: () => of(auditEntries) },
    });
    expectEnglish(el);
    expect([...el.querySelectorAll('th')].map((th) => th.textContent!.trim())).toEqual([
      'When',
      'Who',
      'What',
      'Old text',
      'New text',
      'Files',
    ]);
  });

  it('shows the branch inbox', async () => {
    const { el } = await render(BranchInbox, {
      ...english,
      api: { branchInbox: () => of(pageOf(item)) },
    });
    expectEnglish(el);
    expect(el.querySelector('h1')!.textContent).toBe('Branch inbox');
    expect(el.querySelector('tbody tr')!.textContent).toContain('Waiting for a Supervisor');
  });

  it('shows a guardian a closed conversation, and that writing opens it again', async () => {
    const { el } = await render(ConversationPage, {
      ...english,
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, status: 'Closed' }),
        myChildren: () => of([layan]),
      },
    });

    expectEnglish(el);
    expect(el.querySelector('app-conversation-status')!.textContent).toBe('Closed');
    expect(el.querySelector('form')!.textContent).toContain(
      'This conversation is closed. Sending a message opens it again.',
    );
    expect(buttonIn(el, 'Close conversation')).toBeUndefined();
  });

  it('lets a Supervisor close a conversation, and says why it was not closed', async () => {
    const code = 'conversations.conversations.closing_not_allowed';
    const { el, press, settle } = await render(ConversationPage, {
      ...english,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canClose: true }),
        close: () => throwError(() => ({ status: 403, code, title: '' })),
      },
    });
    buttonIn(el, 'Close conversation')!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toContain('Close this conversation?');
      return found!;
    });
    expectEnglish(dialog);
    expect(dialog.textContent).toContain('opens again if the guardian writes in it.');
    await press('Close conversation', dialog);
    await vi.waitFor(async () => {
      await settle();
      expect(el.querySelector('[role="alert"]')?.textContent).toBe(
        'You cannot close this conversation.',
      );
    });
    expectEnglish(el);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows the branch inbox with overdue, closed and hidden conversations', async () => {
    const { el } = await render(BranchInbox, {
      ...english,
      api: {
        branchInbox: () =>
          of(
            pageOf(
              { ...item, isOverdue: true },
              { ...item, id: 'c2', status: 'Closed', isOverdue: false },
              { ...item, id: 'c3', isHidden: true, isOverdue: false },
            ),
          ),
      },
    });

    expectEnglish(el);
    const labels = [...el.querySelectorAll('tbody tr.mat-mdc-row')].map((row) =>
      [...row.querySelectorAll('.tag')].map((tag) => tag.textContent!.trim()),
    );
    expect(labels).toEqual([
      ['Waiting for a Supervisor', 'Overdue'],
      ['Closed'],
      ['Hidden conversation'],
    ]);
  });

  it('shows the response time, what empty means, and what is refused', async () => {
    const { el, type, submit } = await render(ResponseTimeDialog, {
      ...english,
      api: {
        responseTime: () => of({ workingDays: 2, version: 1 }),
        setResponseTime: () =>
          throwError(() => ({ status: 409, code: 'common.concurrency_conflict', title: '' })),
      },
      providers: [{ provide: MatDialogRef, useValue: { close: vi.fn() } }],
    });

    expectEnglish(el);
    expect(el.querySelector('h2')!.textContent).toBe('Response time');
    expect(el.textContent).toContain('Applies to the whole school, not only to this branch.');
    expect(el.querySelector('label')!.textContent!.trim()).toBe('Response time (working days)');
    expect(el.querySelector('.hint')!.textContent).toBe(
      'If it is left empty, no conversation becomes overdue',
    );
    expect(buttonIn(el, 'Save')).toBeDefined();
    expect(buttonIn(el, 'Cancel')).toBeDefined();

    type('#working-days', '0');
    await submit();
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(
      'Enter a whole number, 1 or more, or leave it empty.',
    );
    type('#working-days', '3');
    await submit();
    expect(el.querySelector('.alert')!.textContent).toContain(
      'Someone else changed the response time. The latest value is shown. You can change it again and save.',
    );
    expectEnglish(el);
  });

  it('shows the care team members, the lines about them and their messages', async () => {
    const { el } = await render(ConversationPage, {
      ...english,
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            canManageMembers: true,
            members: [omar],
            lines: [omarAdded, omarRemoved],
            messages: [
              ...conversation.messages,
              {
                ...conversation.messages[1],
                id: 'm3',
                author: omar.user,
                authorRole: 'CareTeamMember',
              },
            ],
          }),
      },
    });
    expectEnglish(el);
    const members = el.querySelector<HTMLElement>('app-member-list')!;
    expect(members.textContent).toMatch(/Added by .Sara Khaled./);
    expect(members.textContent).toContain('Read only');
    expect(buttonIn(members, 'Allow writing')).toBeDefined();
    const lines = [...el.querySelectorAll('app-conversation-line')].map((line) => line.textContent);
    expect(lines[0]).toMatch(/.Sara Khaled. added .Omar Ali. \(care team\) to the conversation/);
    expect(lines[1]).toMatch(/.Sara Khaled. removed .Omar Ali./);
    expect(el.querySelectorAll('.messages .by')[2].textContent).toContain('Care team member');

    buttonIn(members, 'Remove')!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toMatch(/Remove .Omar Ali.\?/);
      return found!;
    });
    expectEnglish(dialog);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows how to add a care team member, and that nobody is left to add', async () => {
    const { el, submit } = await render(AddMemberDialog, {
      ...english,
      api: { memberCandidates: () => of([]) },
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: 'c1' },
      ],
    });
    expect(el.textContent).toContain('Nobody else on the care team can be added');
    await submit();
    expectEnglish(el);
  });

  it('shows a guardian the activities, and marks one done', async () => {
    stubObjectUrls();
    const { el, press } = await render(ConversationPage, {
      ...english,
      isGuardian: true,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of(activityRequest),
        myChildren: () => of([]),
        attachment: () => of(new Blob(['x'])),
      },
    });
    expect(el.querySelector('app-activity-item .by')!.textContent).toMatch(/Done by .Ahmed Ali./);
    expect(buttonIn(el, 'Undo')).toBeDefined();
    expect(el.querySelector('app-conversation-line')!.textContent).toMatch(
      /.Ahmed Ali. marked done: .Looks at people./,
    );
    await press('Done');
    expect(buttonIn(el, 'Mark as done')).toBeDefined();
    expect(el.querySelector('app-attachment-picker .hint')!.textContent).toBe(
      'One image (PNG, JPEG or WebP) up to 5 MB',
    );
    expectEnglish(el);
  });

  it('shows a Supervisor the form of an activity request', async () => {
    const { el, settle, submit } = await render(NewActivityRequest, {
      ...english,
      inputs: { studentId: 's1' },
      api: { activityOffer: () => of(activityOffer) },
    });
    await submit();
    expectEnglish(el);
    el.querySelectorAll<HTMLElement>('mat-checkbox input')[1].click();
    await settle();
    expectEnglish(el);
  });

  it('shows a Supervisor the form of a new conversation, and why it cannot be started', async () => {
    const code = 'conversations.questions.no_guardian';
    const { el, type, submit } = await render(NewConversation, {
      ...english,
      inputs: { studentId: 's1' },
      api: {
        studentToWriteAbout: () => of(student),
        start: () => throwError(() => ({ status: 409, code })),
      },
    });
    await submit();
    expectEnglish(el);
    expect(el.querySelector('h1')!.textContent).toBe('New conversation');
    type('#conversation-title', 'Visit');
    type('#conversation-message', 'Hello');
    await submit();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'No guardian of this student can sign in',
    );
  });

  it('shows a care team member the conversations they were added to', async () => {
    const { el } = await render(AddedConversations, {
      ...english,
      api: { added: () => of(pageOf(item)) },
    });
    expectEnglish(el);
    expect(el.querySelector('h1')!.textContent).toBe('Conversations I was added to');
  });

  it('shows a hidden conversation as such, and who moved and hid it in its audit', async () => {
    const { el } = await render(ConversationPage, {
      ...english,
      inputs: { id: 'c1' },
      api: { conversation: () => of({ ...conversation, isHidden: true, canActOnHistory: true }) },
    });
    expectEnglish(el);
    expect(el.querySelector('.hidden')!.textContent).toMatch(
      /Hidden conversation.*cannot be shown again/s,
    );
  });

  it('shows who moved and hid a conversation, and why', async () => {
    const { el } = await render(ConversationAudit, {
      ...english,
      inputs: { id: 'c1' },
      api: { audit: () => of(historyEntries) },
    });
    expectEnglish(el);
    const [moved, hidden] = [...el.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(moved).toMatch(/moved from .Layan Ahmed. to .Yousef Ahmed./);
    expect(moved).toContain('Opened on the wrong child');
    expect(hidden).toContain('Whole conversation hidden');
  });

  it.each([
    ['Hide conversation', /“.Homework help.” about .Layan Ahmed..*this cannot be undone/],
    ['Move to another student', /about .Layan Ahmed.\..*can read its whole history/],
  ])('says before "%s" what it means, and why it was refused', async (action, warning) => {
    const refused = () =>
      throwError(() => ({ status: 409, code: 'common.concurrency_conflict', title: '' }));
    const { el, settle } = await render(ConversationPage, {
      ...english,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canActOnHistory: true }),
        moveCandidates: () => of([]),
        hideConversation: refused,
      },
    });
    buttonIn(el, action)!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toMatch(warning);
      return found!;
    });
    // A screen reader says it when the dialog opens.
    expect(descriptionOf(dialog)).toMatch(warning);
    expectEnglish(dialog);
    const reason = dialog.querySelector('textarea')!;
    reason.value = 'Mistake';
    reason.dispatchEvent(new Event('input'));
    dialog.querySelector<HTMLElement>('[type="submit"]')!.click();
    await settle();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expectEnglish(dialog);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('tells a guardian why they cannot write about a student who left', async () => {
    const { el } = await render(ConversationPage, {
      ...english,
      permissions: ['students.my_children.view'],
      isGuardian: true,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canWrite: false }),
        myChildren: () => of([]),
      },
    });
    expectEnglish(el);
    expect(el.textContent).toContain('because the student is no longer at the school.');
  });
});
