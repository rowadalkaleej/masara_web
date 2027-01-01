import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { expectFocusWaitsOn } from '@shared/testing';
import { Subject, of, throwError } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationDetails, ConversationMessage, MB } from '../data-access/models';
import { CP } from '../data-access/permissions';
import {
  buttonIn,
  conversation,
  descriptionOf,
  fileOf,
  photo,
  render,
  report,
  stubObjectUrls,
} from '../testing';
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
      guardian?: boolean;
    } = {},
  ) {
    const guardian = options.guardian ?? userId === 'u1';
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
    const messages = () => [...screen.el.querySelectorAll<HTMLElement>('.messages > li')];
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

    it.each([
      ['guardian of the same child', true],
      ['Supervisor', false],
    ])('gives another %s neither', async (_, guardian) => {
      const { el, messages } = await open('u3', { guardian });
      expect(messages()).toHaveLength(2);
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

      type('.messages textarea', ' Better ');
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
      type('.messages textarea', 'Something else');
      await press('common.cancel');
      expect(messages()[0].textContent).toContain('How can I help at home?');

      await press(EDIT);
      expect(messages()[0].querySelector('textarea')!.value).toBe('How can I help at home?');
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
      expect(messages()[0].querySelector('textarea')).toBeNull();
      expect(edit).not.toHaveBeenCalled();
    });

    it('keeps the form while the edit is sent, with "Cancel" waiting too', async () => {
      const edit = vi.fn(() => new Subject());
      const { messages, press, type, settle } = await open('u1', { api: { edit } });
      await press(EDIT);
      type('.messages textarea', 'Better');
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
      buttonIn(messages()[0], 'common.cancel')!.focus();
      expectFocusWaitsOn('common.cancel');
      await press('common.cancel');
      expect(messages()[0].querySelector('textarea')!.value).toBe('Better');
    });

    it('needs a text when editing, except beside files', async () => {
      stubObjectUrls();
      const edit = vi.fn(() => new Subject());
      const { shown, messages, press, type, settle } = await open('u1', {
        api: { edit, attachment: () => of(new Blob()) },
      });
      const save = async () => {
        type('.messages textarea', ' ');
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
    it('gives nothing to do on their own message to someone who only reads now', async () => {
      const { messages } = await open('u1', { stored: { ...conversation, canWrite: false } });
      expect(buttonIn(messages()[0], EDIT)).toBeUndefined();
      expect(buttonIn(messages()[0], DELETE)).toBeUndefined();
    });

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
      const reloaded = new Subject<ConversationDetails>();
      const load = vi.fn().mockReturnValueOnce(of(conversation)).mockReturnValue(reloaded);
      const { messages, press, settle } = await open('u1', {
        api: { conversation: load, delete: () => throwError(() => refusal) },
      });
      await press(DELETE);
      expect(load).toHaveBeenCalledTimes(2);
      expect(messages()[0].textContent).toContain(`conversations.errors.messages.${code}`);

      // The line in its place now says it all.
      reloaded.next(withFirst({ state: 'Hidden', ...gone }));
      await settle();
      expect(messages()[0].textContent).toContain('conversations.message.hidden');
      expect(messages()[0].querySelector('[role="alert"]')).toBeNull();
    });

    it("says that the student's branch is inactive, and keeps the message and what was typed", async () => {
      const refusal = { status: 409, code: 'conversations.questions.branch_inactive', title: '' };
      const refused = () => throwError(() => refusal);
      const { el, messages, press, type } = await open('u1', {
        api: { edit: refused, delete: refused },
      });
      const alert = () => messages()[0].querySelector('[role="alert"]')?.textContent;
      await press(DELETE);
      expect(alert()).toBe('conversations.errors.questions.branch_inactive');
      expect(messages()[0].textContent).toContain(fromGuardian.text);

      await press(EDIT);
      expect(alert()).toBeUndefined();
      type('.messages textarea', 'Mine');
      await press('common.save');
      expect(alert()).toBe('conversations.errors.questions.branch_inactive');
      expect(el.querySelector<HTMLTextAreaElement>('.messages textarea')!.value).toBe('Mine');
    });

    it('clears an old error when the message is reloaded', async () => {
      const { shown, messages, press } = await open('u1', {
        api: { delete: () => throwError(() => ({ status: 503, code: 'unexpected', title: '' })) },
      });
      await press(DELETE);
      expect(messages()[0].querySelector('[role="alert"]')).not.toBeNull();

      shown.stored = withFirst({});
      await press('conversations.conversation.refresh');
      expect(messages()[0].querySelector('[role="alert"]')).toBeNull();
    });

    it('tells a participant who may only read that they cannot change it', async () => {
      const code = 'conversations.conversations.read_only';
      const { messages, press } = await open('u1', {
        api: { delete: () => throwError(() => ({ status: 403, code, title: '' })) },
      });
      await press(DELETE);
      expect(messages()[0].textContent).toContain('conversations.errors.conversations.read_only');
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

  describe('a successful change', () => {
    const toasts = () =>
      TestBed.inject(NotificationService)
        .notifications()
        .map((n) => [n.severity, n.messageKey]);

    it.each([
      ['delete', DELETE, 'conversations.message.deleteDone'],
      ['hide', HIDE, 'conversations.message.hideDone'],
    ] as const)('toasts after a %s, and moves focus to the message', async (call, label, toast) => {
      const { shown, messages, press } = await open('u1', {
        stored: { ...conversation, canHideMessages: true },
        api: { [call]: () => of(undefined) },
      });
      shown.stored = withFirst({ state: 'Deleted', ...gone });
      buttonIn(messages()[0], label)!.focus();
      await press(label);
      expect(toasts()).toEqual([['success', toast]]);
      expect(document.activeElement).toBe(messages()[0].querySelector('[tabindex="-1"]'));
    });

    it('toasts after an edit, and moves focus back to Edit', async () => {
      const edited = { ...fromGuardian, text: 'Better', state: 'Edited' as const };
      const { messages, press, type } = await open('u1', { api: { edit: () => of(edited) } });
      await press(EDIT);
      expect(document.activeElement).toBe(messages()[0].querySelector('textarea'));
      type('.messages textarea', 'Better');
      await press('common.save');
      expect(toasts()).toEqual([['success', 'conversations.message.editDone']]);
      expect(document.activeElement).toBe(buttonIn(messages()[0], EDIT));
    });

    it('moves focus back to Edit when the edit is cancelled, with no toast', async () => {
      const { messages, press } = await open('u1');
      await press(EDIT);
      await press('common.cancel');
      expect(document.activeElement).toBe(buttonIn(messages()[0], EDIT));
      expect(toasts()).toEqual([]);
    });

    it('keeps the focus on Delete while it waits and after a failure', async () => {
      const answer = new Subject<void>();
      const remove = vi.fn(() => answer);
      const { messages, press, settle } = await open('u1', { api: { delete: remove } });
      const button = buttonIn(messages()[0], DELETE)!;
      button.focus();
      await press(DELETE);
      expectFocusWaitsOn(DELETE);
      await press(DELETE);
      expect(remove).toHaveBeenCalledTimes(1);

      answer.error({ status: 503, code: 'unexpected', title: '' });
      await settle();
      expect(document.activeElement).toBe(button);
      expect(button.getAttribute('aria-disabled')).toBeNull();
    });

    it('does not take focus from someone who went on to write a reply', async () => {
      const answer = new Subject<void>();
      const { el, press, settle } = await open('u1', { api: { delete: () => answer } });
      await press(DELETE);
      const reply = el.querySelector<HTMLElement>('#reply')!;
      reply.focus();
      answer.next();
      await settle();
      expect(document.activeElement).toBe(reply);
    });
  });

  describe('changed elsewhere while it is being edited', () => {
    const CHANGED = 'conversations.message.changedMeanwhile';
    const REFRESH = 'conversations.conversation.refresh';

    it('shows the newer text beside what was typed, which may still be saved', async () => {
      const edit = vi.fn(() => new Subject());
      const { shown, messages, press, type } = await open('u1', { api: { edit } });
      await press(EDIT);
      type('.messages textarea', 'Mine');
      shown.stored = withFirst({ text: 'From another tab', state: 'Edited' });
      await press(REFRESH);

      expect(messages()[0].querySelector('[role="alert"]')!.textContent).toContain(CHANGED);
      expect(messages()[0].textContent).toContain('From another tab');
      expect(messages()[0].querySelector('textarea')!.value).toBe('Mine');
      await press('common.save');
      expect(edit).toHaveBeenCalledExactlyOnceWith('c1', 'm1', 'Mine');
    });

    it('says nothing when the reloaded text is the same', async () => {
      const { shown, messages, press } = await open('u1');
      await press(EDIT);
      shown.stored = withFirst({});
      await press(REFRESH);
      expect(messages()[0].querySelector('textarea')).not.toBeNull();
      expect(messages()[0].textContent).not.toContain(CHANGED);
    });

    it.each(['Deleted', 'Hidden'] as const)(
      'says so in place of the form when it was %s',
      async (state) => {
        const { shown, messages, press } = await open('u1');
        await press(EDIT);
        shown.stored = withFirst({ state, ...gone });
        await press(REFRESH);
        expect(messages()[0].querySelector('textarea')).toBeNull();
        expect(messages()[0].querySelector('[role="alert"]')!.textContent).toContain(
          `conversations.message.editLost.${state}`,
        );
        expect(document.activeElement).toBe(messages()[0].querySelector('[tabindex="-1"]'));
      },
    );

    it('says so when saving is what finds out', async () => {
      const refusal = { status: 409, code: 'conversations.messages.gone', title: '' };
      const { shown, messages, press, type } = await open('u1', {
        api: { edit: () => throwError(() => refusal) },
      });
      await press(EDIT);
      type('.messages textarea', 'Mine');
      shown.stored = withFirst({ state: 'Hidden', ...gone });
      await press('common.save');
      expect(messages()[0].textContent).toContain('conversations.message.editLost.Hidden');
    });
  });

  it('describes its buttons with its author and time', async () => {
    const { messages } = await open('u1', { stored: { ...conversation, canHideMessages: true } });
    for (const label of [EDIT, DELETE, HIDE]) {
      const described = descriptionOf(buttonIn(messages()[0], label)!);
      expect(described).toContain('Ahmed Ali');
      expect(described).toContain('20/12/2026 10:00');
    }
  });

  describe.each([
    ['a guardian', 'u1', fromGuardian],
    ['a Supervisor', 'u2', fromSupervisor],
  ])('the files %s attaches', (_, userId, own) => {
    it('are sent and shown, one of each kind', async () => {
      stubObjectUrls();
      const files = [
        fileOf('homework.png', 'image/png', 5 * MB),
        fileOf('report.pdf', 'application/pdf', 10 * MB),
        fileOf('voice.mp3', 'audio/mpeg', 20 * MB),
        fileOf('film.mp4', 'video/mp4', 50 * MB),
      ];
      const kinds = ['Image', 'Pdf', 'Audio', 'Video'] as const;
      const written: ConversationMessage = {
        ...own,
        id: 'm3',
        attachments: files.map((file, i) => ({
          id: `f${i}`,
          fileName: file.name,
          contentType: file.type,
          kind: kinds[i],
          size: file.size,
        })),
      };
      const reply = vi.fn(() => of(written));
      const { el, shown, messages, pick, submit } = await open(userId, {
        api: { reply, attachment: () => of(new Blob()) },
      });
      await pick(...files);
      expect(el.querySelector('app-attachment-picker [role="alert"]')).toBeNull();
      shown.stored = { ...conversation, messages: [...conversation.messages, written] };
      await submit();

      expect(reply).toHaveBeenCalledExactlyOnceWith('c1', '', files);
      const names = [...messages()[2].querySelectorAll('app-conversation-attachment .name')];
      expect(names.map((n) => n.textContent)).toEqual(files.map((f) => f.name));
    });

    it('are refused when they are of another kind or too large, and are not sent', async () => {
      const reply = vi.fn();
      const { el, pick, submit } = await open(userId, { api: { reply } });
      for (const [file, reason] of [
        [fileOf('letter.docx', 'application/msword'), 'type'],
        [fileOf('homework.png', 'image/png', 5 * MB + 1), 'too_large'],
        [fileOf('report.pdf', 'application/pdf', 10 * MB + 1), 'too_large'],
        [fileOf('voice.mp3', 'audio/mpeg', 20 * MB + 1), 'too_large'],
        [fileOf('film.mp4', 'video/mp4', 50 * MB + 1), 'too_large'],
      ] as const) {
        await pick(file);
        const refusal = el.querySelector('app-attachment-picker [role="alert"]')!.textContent;
        expect(refusal!.trim(), file.name).toBe(`conversations.files.refused.${reason}`);
        expect(el.querySelector('app-attachment-picker li')).toBeNull();
      }
      await submit();
      expect(reply).not.toHaveBeenCalled();
    });
  });

  it('lets a Supervisor reply with files, then edit and delete their own message', async () => {
    stubObjectUrls();
    const written: ConversationMessage = {
      ...fromSupervisor,
      id: 'm3',
      text: 'See the sheet.',
      attachments: [report],
    };
    const edited = { ...written, text: 'See the new sheet.', state: 'Edited' as const };
    const withThird = (message: ConversationMessage) => ({
      ...conversation,
      messages: [...conversation.messages, message],
    });
    const reply = vi.fn(() => of(written));
    const edit = vi.fn(() => of(edited));
    const remove = vi.fn(() => of(undefined));
    const { shown, messages, pick, press, type, submit } = await open('u2', {
      api: { reply, edit, delete: remove },
    });

    const file = fileOf('report.pdf', 'application/pdf');
    await pick(file);
    type('#reply', 'See the sheet.');
    shown.stored = withThird(written);
    await submit();
    expect(reply).toHaveBeenCalledExactlyOnceWith('c1', 'See the sheet.', [file]);
    expect(messages()).toHaveLength(3);
    expect(messages()[2].textContent).toContain('report.pdf');

    await press(EDIT, messages()[2]);
    type('.messages textarea', 'See the new sheet.');
    shown.stored = withThird(edited);
    await press('common.save');
    expect(edit).toHaveBeenCalledExactlyOnceWith('c1', 'm3', 'See the new sheet.');
    expect(messages()[2].textContent).toContain('See the new sheet.');
    expect(messages()[2].textContent).toContain('report.pdf');

    shown.stored = withThird({ ...edited, state: 'Deleted', ...gone });
    await press(DELETE, messages()[2]);
    expect(remove).toHaveBeenCalledExactlyOnceWith('c1', 'm3');
    expect(messages()[2].textContent).toContain('conversations.message.deleted');
    expect(messages()[2].textContent).not.toContain('report.pdf');
  });

  describe('the link to the audit', () => {
    it('is not there for a guardian', async () => {
      const { el } = await open('u1');
      expect(buttonIn(el, 'conversations.audit.open')).toBeUndefined();
      expect(el.querySelector('a[href$="/audit"]')).toBeNull();
    });

    it.each([true, false])('is there only when the API allows it (%s)', async (canReadAudit) => {
      const { el } = await open('u2', { stored: { ...conversation, canReadAudit } });
      const link = buttonIn(el, 'conversations.audit.open');
      expect(link?.getAttribute('href')).toBe(canReadAudit ? '/conversations/c1/audit' : undefined);
    });
  });
});
