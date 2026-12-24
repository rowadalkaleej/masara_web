import { ConfirmService } from '@shared';
import { Subject, of, throwError } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationDetails, ConversationMessage } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { buttonIn, conversation, photo, render, stubObjectUrls } from '../testing';
import { ConversationPage } from './conversation';

const EDIT = 'conversations.message.edit';
const DELETE = 'conversations.message.delete';
const HIDE = 'conversations.message.hide';

const [fromGuardian, fromSupervisor] = conversation.messages;
const withFirst = (changes: Partial<ConversationMessage>): ConversationDetails => ({
  ...conversation,
  messages: [{ ...fromGuardian, ...changes }, fromSupervisor],
});
const gone = { text: null, attachments: [] };

describe('A message in a conversation', () => {
  /** u1 is the guardian who wrote the first message, u2 the Supervisor who wrote the second. */
  async function open(
    userId: string,
    options: {
      stored?: ConversationDetails;
      api?: Partial<Record<keyof ConversationsApi, unknown>>;
      confirmed?: boolean;
    } = {},
  ) {
    const guardian = userId === 'u1';
    const shown = { stored: options.stored ?? conversation };
    const load = vi.fn(() => of(shown.stored));
    const ask = vi.fn(async () => options.confirmed ?? true);
    const screen = await render(ConversationPage, {
      userId,
      permissions: [guardian ? CP.myChildrenView : CP.studentsView],
      inputs: { id: 'c1' },
      api: {
        conversation: load,
        myChildren: () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]),
        ...options.api,
      },
      providers: [{ provide: ConfirmService, useValue: { ask } }],
    });
    const messages = () => [...screen.el.querySelectorAll<HTMLElement>('ol > li')];
    return { ...screen, shown, load, ask, messages };
  }

  describe('actions of its author', () => {
    it.each([
      ['a guardian', 'u1', 0],
      ['a Supervisor', 'u2', 1],
    ])('gives %s Edit and Delete on their own message only', async (_, userId, own) => {
      const { messages } = await open(userId);
      messages().forEach((message, i) => {
        expect(!!buttonIn(message, EDIT)).toBe(i === own);
        expect(!!buttonIn(message, DELETE)).toBe(i === own);
      });
    });

    it('gives another guardian of the same child neither', async () => {
      const { el } = await open('u3');
      expect(buttonIn(el, EDIT)).toBeUndefined();
      expect(buttonIn(el, DELETE)).toBeUndefined();
    });

    it('edits the text in place, reloads, and leaves the status alone', async () => {
      const edited = { ...fromGuardian, text: 'Better', state: 'Edited' as const };
      const edit = vi.fn(() => of(edited));
      const { el, shown, load, messages, press, type, settle } = await open('u1', {
        api: { edit },
      });
      const status = () => el.querySelector('app-conversation-status')!.textContent;
      const before = status();
      await press(EDIT);
      const box = messages()[0].querySelector('textarea')!;
      expect(box.value).toBe('How can I help at home?');

      type('ol textarea', ' Better ');
      shown.stored = withFirst(edited);
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();

      expect(edit).toHaveBeenCalledExactlyOnceWith('c1', 'm1', 'Better');
      expect(load).toHaveBeenCalledTimes(2);
      expect(messages()[0].querySelector('textarea')).toBeNull();
      expect(messages()[0].textContent).toContain('Better');
      expect(status()).toBe(before);
    });

    it('leaves the message as it was when the edit is cancelled or changes nothing', async () => {
      const edit = vi.fn();
      const { messages, press, type, settle } = await open('u1', { api: { edit } });
      await press(EDIT);
      type('ol textarea', 'Something else');
      await press('common.cancel');
      expect(messages()[0].textContent).toContain('How can I help at home?');

      await press(EDIT);
      expect(messages()[0].querySelector('textarea')!.value).toBe('How can I help at home?');
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
      expect(messages()[0].querySelector('textarea')).toBeNull();
      expect(edit).not.toHaveBeenCalled();
    });

    it('needs a text when editing, except beside files', async () => {
      stubObjectUrls();
      const edit = vi.fn(() => new Subject());
      const { shown, messages, press, type, settle } = await open('u1', {
        api: { edit, attachment: () => of(new Blob()) },
      });
      const save = async () => {
        type('ol textarea', ' ');
        messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
        await settle();
      };
      await press(EDIT);
      await save();
      expect(messages()[0].textContent).toContain('validation.required');
      expect(edit).not.toHaveBeenCalled();

      await press('common.cancel');
      shown.stored = withFirst({ attachments: [photo] });
      await press('conversations.conversation.refresh');
      await press(EDIT);
      await save();
      expect(edit).toHaveBeenCalledExactlyOnceWith('c1', 'm1', '');
    });

    it('deletes after a confirmation, reloads, and leaves the status alone', async () => {
      const remove = vi.fn(() => of(undefined));
      const { el, shown, load, ask, messages, press } = await open('u1', {
        api: { delete: remove },
      });
      const before = el.querySelector('app-conversation-status')!.textContent;
      shown.stored = withFirst({ state: 'Deleted', ...gone });
      await press(DELETE);

      expect(ask).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ titleKey: 'conversations.message.deleteTitle', danger: true }),
      );
      expect(remove).toHaveBeenCalledExactlyOnceWith('c1', 'm1');
      expect(load).toHaveBeenCalledTimes(2);
      expect(messages()[0].textContent).toContain('conversations.message.deleted');
      expect(el.querySelector('app-conversation-status')!.textContent).toBe(before);
    });

    it('deletes nothing when the confirmation is refused', async () => {
      const remove = vi.fn();
      const { load, press } = await open('u1', { api: { delete: remove }, confirmed: false });
      await press(DELETE);
      expect(remove).not.toHaveBeenCalled();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('takes a deleted message off the screen even when the reload fails', async () => {
      const load = vi
        .fn()
        .mockReturnValueOnce(of(conversation))
        .mockReturnValue(throwError(() => ({ status: 503, code: 'unexpected', title: '' })));
      const { el, messages, press } = await open('u1', {
        api: { delete: () => of(undefined), conversation: load },
      });
      await press(DELETE);
      expect(messages()[0].textContent).not.toContain('How can I help at home?');
      expect(messages()[0].textContent).toContain('conversations.message.deleted');
      expect(el.textContent).toContain('conversations.conversation.failed');
    });
  });

  describe('its state', () => {
    it('marks an edited message with the time of the edit', async () => {
      const { messages } = await open('u1', {
        stored: withFirst({ state: 'Edited', editedAt: '2026-12-22T09:00:00Z' }),
      });
      expect(messages()[0].textContent).toContain('conversations.message.edited');
      expect(messages()[0].textContent).toContain('22/12/2026 12:00');
      expect(messages()[0].textContent).toContain('How can I help at home?');
      expect(messages()[1].textContent).not.toContain('conversations.message.edited');
    });

    it.each([
      ['Deleted', 'conversations.message.deleted'],
      ['Hidden', 'conversations.message.hidden'],
    ] as const)('shows only a line for a %s message', async (state, line) => {
      const { messages } = await open('u1', {
        stored: { ...withFirst({ state, ...gone }), canHideMessages: true },
      });
      const message = messages()[0];
      expect(message.textContent).toContain(line);
      expect(message.querySelector('button, a, textarea, img, .text')).toBeNull();
    });
  });

  describe('hiding', () => {
    const asModerator = { stored: { ...conversation, canHideMessages: true } };

    it("offers a Supervisor Hide on a guardian's message, not on a Supervisor's", async () => {
      const { messages } = await open('u2', asModerator);
      expect(buttonIn(messages()[0], HIDE)).toBeDefined();
      expect(buttonIn(messages()[1], HIDE)).toBeUndefined();
    });

    it('offers it to nobody the API does not let hide, a guardian for one', async () => {
      const { el } = await open('u1');
      expect(buttonIn(el, HIDE)).toBeUndefined();
    });

    it('hides after a confirmation, reloads, and leaves the status alone', async () => {
      const hide = vi.fn(() => of(undefined));
      const { el, shown, load, ask, messages, press } = await open('u2', {
        ...asModerator,
        api: { hide },
      });
      const before = el.querySelector('app-conversation-status')!.textContent;
      shown.stored = withFirst({ state: 'Hidden', ...gone });
      await press(HIDE);

      expect(ask).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ titleKey: 'conversations.message.hideTitle' }),
      );
      expect(hide).toHaveBeenCalledExactlyOnceWith('c1', 'm1');
      expect(load).toHaveBeenCalledTimes(2);
      expect(messages()[0].textContent).toContain('conversations.message.hidden');
      expect(el.querySelector('app-conversation-status')!.textContent).toBe(before);
    });

    it('hides nothing when the confirmation is refused', async () => {
      const hide = vi.fn();
      const { press } = await open('u2', { ...asModerator, api: { hide }, confirmed: false });
      await press(HIDE);
      expect(hide).not.toHaveBeenCalled();
    });
  });

  describe('refusals', () => {
    it.each([
      [403, 'conversations.messages.not_author', 'conversations.errors.messages.not_author'],
      [503, 'unexpected', 'errors.unavailable'],
    ])('says why a change failed (%i) and keeps the message', async (status, code, shownKey) => {
      const { load, messages, press } = await open('u1', {
        api: { delete: () => throwError(() => ({ status, code, title: '' })) },
      });
      await press(DELETE);
      expect(messages()[0].querySelector('[role="alert"]')!.textContent).toContain(shownKey);
      expect(messages()[0].textContent).toContain('How can I help at home?');
      expect(load).toHaveBeenCalledTimes(1);
    });

    it.each([
      [409, 'gone'],
      [404, 'not_found'],
    ])('reloads when the message was changed meanwhile (%i)', async (status, code) => {
      const refusal = { status, code: `conversations.messages.${code}`, title: '' };
      const { load, shown, messages, press } = await open('u1', {
        api: { delete: () => throwError(() => refusal) },
      });
      shown.stored = withFirst({ state: 'Hidden', ...gone });
      await press(DELETE);
      expect(load).toHaveBeenCalledTimes(2);
      expect(messages()[0].textContent).toContain('conversations.message.hidden');
      expect(messages()[0].textContent).toContain(`conversations.errors.messages.${code}`);
    });

    it('does nothing more when the page was left before the answer', async () => {
      const answer = new Subject<void>();
      const { fixture, load, press } = await open('u1', { api: { delete: () => answer } });
      await press(DELETE);
      fixture.destroy();
      expect(answer.observed).toBe(true);
      expect(() => answer.next()).not.toThrow();
      expect(load).toHaveBeenCalledTimes(1);
    });
  });

  describe('the link to the audit', () => {
    it.each([true, false])('is there only when the API allows it (%s)', async (canReadAudit) => {
      const { el } = await open('u2', { stored: { ...conversation, canReadAudit } });
      const link = buttonIn(el, 'conversations.audit.open');
      expect(link?.getAttribute('href')).toBe(canReadAudit ? '/conversations/c1/audit' : undefined);
    });
  });
});
