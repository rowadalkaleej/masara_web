import { ConversationAudit } from '@modules/conversations/feature-audit/conversation-audit';
import { BranchInbox } from '@modules/conversations/feature-branch-inbox/branch-inbox';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { AskQuestion } from '@modules/conversations/feature-my-conversations/ask-question';
import {
  auditEntries,
  buttonIn,
  conversation,
  fileOf,
  item,
  pageOf,
  photo,
  render,
  report,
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
    const messages = [...el.querySelectorAll<HTMLElement>('ol > li')];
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
});
