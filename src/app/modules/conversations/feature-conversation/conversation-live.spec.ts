import { TranslocoService } from '@jsverse/transloco';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { LiveTyping } from '../data-access/live-events';
import { ConversationDetails, ConversationMessage } from '../data-access/models';
import { CP } from '../data-access/permissions';
import {
  buttonIn,
  conversation,
  fileOf,
  intersect,
  photo,
  render,
  stubObjectUrls,
  watchedElements,
} from '../testing';
import { ConversationPage } from './conversation';

const [fromGuardian, fromSupervisor] = conversation.messages;
const EDIT = 'conversations.message.edit';
const DELETE = 'conversations.message.delete';
const TO_NEW = 'conversations.conversation.toNewMessages';
const NEW_MESSAGES = 'conversations.conversation.newMessages';
const at = '2026-12-22T09:00:00Z';

const written = (
  id: string,
  by: ConversationMessage = fromSupervisor,
  text = `Text of ${id}`,
): ConversationMessage => ({ ...by, id, text, sentAt: at });
const withMessages = (...more: ConversationMessage[]): ConversationDetails => ({
  ...conversation,
  messages: [...conversation.messages, ...more],
});
const posted = (messageId: string, conversationId = 'c1') =>
  ({
    name: 'messagePosted',
    data: { conversationId, messageId, lastMessageAt: at },
  }) as const;
const connected = { name: 'connected', data: { keepAliveSeconds: 15 } } as const;

const ahmed = {
  userId: 'u1',
  name: 'أحمد علي',
  nameEn: 'Ahmed Ali',
  isOnline: false,
  lastSeenAt: '2026-12-22T06:15:00Z',
};
const hind = { userId: 'u3', name: 'هند سالم', nameEn: null, isOnline: true, lastSeenAt: null };

describe('ConversationPage, live', () => {
  /** u1 is a guardian of the child, u2 the Supervisor. Timers are fake once it is open. */
  async function open(
    userId: 'u1' | 'u2',
    options: {
      stored?: ConversationDetails;
      api?: Partial<Record<keyof ConversationsApi, unknown>>;
      permissions?: string[];
    } = {},
  ) {
    const guardian = userId === 'u1';
    const shown = { stored: options.stored ?? conversation };
    const load = vi.fn<(id: string, quiet?: boolean) => Observable<ConversationDetails>>(() =>
      // New objects each time, as they come from the API.
      of(structuredClone(shown.stored)),
    );
    const read = vi.fn((): Observable<void> => of(undefined));
    const typing = vi.fn((): Observable<void> => of(undefined));
    const announce = vi.fn((text: string, politeness: string) =>
      Promise.resolve([text, politeness]),
    );
    const screen = await render(ConversationPage, {
      userId,
      permissions: options.permissions ?? [guardian ? CP.myChildrenView : CP.studentsView],
      translations: { 'conversations.typing.names': '{{names}}' },
      inputs: { id: 'c1' },
      api: {
        conversation: load,
        myChildren: () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]),
        read,
        typing,
        ...options.api,
      },
      providers: [{ provide: LiveAnnouncer, useValue: { announce } }],
    });
    vi.useFakeTimers({ now: new Date('2026-12-24T09:00:00Z') });
    const { el, fixture, live } = screen;
    /** Lets time pass, and what came of it show. */
    const wait = async (ms = 0) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const messages = () => [...el.querySelectorAll<HTMLElement>('.messages > li')];
    return {
      ...screen,
      shown,
      load,
      read,
      typing,
      announce,
      wait,
      messages,
      box: () => el.querySelector<HTMLTextAreaElement>('#reply')!,
      click: async (label: string, scope: ParentNode = el) => {
        buttonIn(scope, label)!.click();
        await wait();
      },
      /** The API has this now, and the live connection tells of it. */
      post: async (...more: ConversationMessage[]) => {
        shown.stored = withMessages(...more);
        live.send(posted(more[more.length - 1].id));
        await wait(300);
      },
    };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('changes made by others', () => {
    it.each(['u1', 'u2'] as const)('show without a refresh (%s)', async (userId) => {
      const { live, shown, load, wait, messages, el } = await open(userId);
      shown.stored = { ...withMessages(written('m3')), status: 'WaitingForSupervisor' };
      live.send(posted('m3'));
      await wait(300);
      expect(messages().map((m) => m.dataset['id'])).toEqual(['m1', 'm2', 'm3']);
      expect(el.querySelector('app-conversation-status')!.textContent).toContain(
        'WaitingForSupervisor',
      );
      expect(load).toHaveBeenLastCalledWith('c1', true);

      shown.stored = withMessages({ ...written('m3'), state: 'Hidden', text: null });
      live.send({
        name: 'messageChanged',
        data: { conversationId: 'c1', messageId: 'm3', change: 'Hidden' },
      });
      await wait(300);
      expect(messages()[2].textContent).toContain('conversations.message.hidden');
    });

    it('are read once for a burst, and not at all when they are elsewhere', async () => {
      const { live, load, wait } = await open('u1');
      load.mockClear();
      live.send(posted('m9', 'c2'));
      await wait(1000);
      expect(load).not.toHaveBeenCalled();

      for (const id of ['m3', 'm4', 'm5']) live.send(posted(id));
      live.send({
        name: 'statusChanged',
        data: { conversationId: 'c1', status: 'WaitingForGuardian', lastMessageAt: at },
      });
      await wait(1000);
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('take the status from the API, whatever order two events about it come in', async () => {
      const { live, shown, wait, el } = await open('u2');
      const status = (value: ConversationDetails['status'], lastMessageAt: string) =>
        live.send({
          name: 'statusChanged',
          data: { conversationId: 'c1', status: value, lastMessageAt },
        });
      shown.stored = { ...conversation, status: 'WaitingForSupervisor' };
      status('WaitingForSupervisor', '2026-12-22T09:00:01Z');
      status('WaitingForGuardian', '2026-12-22T09:00:00Z');
      await wait();
      // Not even for a moment.
      const tag = () => el.querySelector('app-conversation-status')!.textContent;
      expect(tag()).toContain('WaitingForGuardian');
      await wait(300);
      expect(tag()).toContain('WaitingForSupervisor');
    });

    it.each(['u1', 'u2'] as const)(
      'show that it was closed, though the time of the last message is the same (%s)',
      async (userId) => {
        const { live, shown, wait, el } = await open(userId);
        shown.stored = { ...conversation, status: 'Closed' };
        live.send({
          name: 'statusChanged',
          data: {
            conversationId: 'c1',
            status: 'Closed',
            lastMessageAt: conversation.messages[1].sentAt,
          },
        });
        await wait(300);
        expect(el.querySelector('app-conversation-status')!.textContent).toContain('Closed');
      },
    );

    it('are not read when it became overdue, which only the inbox shows', async () => {
      const { live, load, wait } = await open('u2');
      load.mockClear();
      live.send({ name: 'conversationOverdue', data: { conversationId: 'c1' } });
      await wait(1000);
      expect(load).not.toHaveBeenCalled();
    });

    it('are read after every connect, so nothing said while it was down is missed', async () => {
      const { live, shown, load, wait, messages } = await open('u1');
      load.mockClear();
      for (const [i, id] of ['m3', 'm4'].entries()) {
        shown.stored = withMessages(...['m3', 'm4'].slice(0, i + 1).map((m) => written(m)));
        live.send(connected);
        await wait(300);
        expect(load).toHaveBeenCalledTimes(i + 1);
        expect(messages().at(-1)!.dataset['id']).toBe(id);
      }
    });

    it('show each one time when they came while it was down and are told again after it', async () => {
      const { live, shown, wait, messages } = await open('u1');
      live.problem.set('down');
      shown.stored = withMessages(written('m3'), written('m4'));
      await wait(10_000);
      expect(messages()).toHaveLength(2);

      live.problem.set(null);
      live.send(connected);
      await wait(300);
      live.send(posted('m4'));
      await wait(300);
      expect(messages().map((m) => m.dataset['id'])).toEqual(['m1', 'm2', 'm3', 'm4']);
    });

    it.each(['u1', 'u2'] as const)(
      'show an edited text with its mark, and only a line for a deleted message (%s)',
      async (userId) => {
        stubObjectUrls();
        const { live, shown, wait, messages } = await open(userId, {
          stored: withMessages({ ...written('m3'), attachments: [photo] }),
          api: { attachment: () => of(new Blob()) },
        });
        const change = async (kind: 'Edited' | 'Deleted', message: ConversationMessage) => {
          shown.stored = withMessages(message);
          live.send({
            name: 'messageChanged',
            data: { conversationId: 'c1', messageId: 'm3', change: kind },
          });
          await wait(300);
        };
        expect(messages()[2].textContent).toContain('Text of m3');
        const edited = { ...written('m3'), text: 'Better', attachments: [photo] };
        await change('Edited', { ...edited, state: 'Edited', editedAt: at });
        expect(messages()[2].textContent).toContain('Better');
        expect(messages()[2].textContent).not.toContain('Text of m3');
        expect(messages()[2].textContent).toContain('conversations.message.edited');
        expect(messages()[2].textContent).toContain('homework.png');

        await change('Deleted', { ...edited, state: 'Deleted', text: null, attachments: [] });
        expect(messages()[2].textContent).toContain('conversations.message.deleted');
        expect(messages()[2].textContent).not.toMatch(/Better|homework\.png/);
      },
    );

    it('show one time when the own reply comes over the live connection first', async () => {
      const sent = new Subject<ConversationMessage>();
      const { type, el, wait, post, messages, box, announce } = await open('u1', {
        api: { reply: () => sent },
      });
      const mine = written('m3', fromGuardian);
      type('#reply', 'Mine');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await wait();
      await post(mine);
      expect(messages()).toHaveLength(3);
      sent.next(mine);
      sent.complete();
      await wait(1000);
      expect(messages()).toHaveLength(3);
      expect(box().value).toBe('');
      expect(announce).not.toHaveBeenCalled();
    });

    it('do not take the screen away when they cannot be read, and are read again', async () => {
      const { load, live, wait, messages, post, el } = await open('u1');
      load.mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })));
      await post(written('m3'));
      expect(messages()).toHaveLength(2);
      expect(el.querySelector('[role="alert"]')).toBeNull();
      expect(el.querySelector('app-live-notice')!.textContent).toContain('conversations.live.down');
      await wait(2000);
      expect(messages()).toHaveLength(3);
      expect(el.querySelector('app-live-notice')!.textContent!.trim()).toBe('');
      expect(live.isUsed()).toBe(true);
    });

    it('are announced also when the account of who wrote them was erased since', async () => {
      const { post, announce, messages } = await open('u2');
      await post(written('m3', { ...fromGuardian, author: null }));
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        'conversations.conversation.newMessageFrom',
        'polite',
      );
      const message = messages()[2];
      expect(message.querySelector('.by strong')!.textContent!.trim()).toBe(
        'common.formerGuardian',
      );
      // It is nobody's own, so nobody edits it.
      expect(buttonIn(message, 'conversations.message.edit')).toBeUndefined();
    });

    it('are announced politely when the other side wrote them, not what the person did', async () => {
      const { post, announce } = await open('u1');
      expect(announce).not.toHaveBeenCalled();
      await post(written('m3'));
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        'conversations.conversation.newMessageFrom',
        'polite',
      );
      await post(written('m3'), written('m4', fromGuardian));
      expect(announce).toHaveBeenCalledTimes(1);
      await post(written('m3'), written('m4', fromGuardian), written('m5'), written('m6'));
      expect(announce).toHaveBeenLastCalledWith(NEW_MESSAGES, 'polite');
      expect(announce).toHaveBeenCalledTimes(2);
    });
  });

  describe('what the person is doing', () => {
    it('survives: the draft, picked files, an edit and the focus', async () => {
      stubObjectUrls();
      const { type, pick, post, click, messages, box, el, wait } = await open('u1', {
        api: { attachment: () => of(new Blob()) },
      });
      vi.useRealTimers();
      await pick(fileOf('homework.png', 'image/png'));
      vi.useFakeTimers();
      type('#reply', 'Half a rep');
      await click(EDIT, messages()[0]);
      const edited = messages()[0].querySelector('textarea')!;
      type('.messages textarea', 'Half an ed');
      edited.focus();
      edited.setSelectionRange(2, 4);

      await post({ ...written('m3'), attachments: [photo] });
      await wait(1000);
      expect(messages()).toHaveLength(3);
      expect(box().value).toBe('Half a rep');
      expect(el.querySelector('app-attachment-picker li')!.textContent).toContain('homework.png');
      expect(messages()[0].querySelector('textarea')).toBe(edited);
      expect(edited.value).toBe('Half an ed');
      expect(document.activeElement).toBe(edited);
      expect([edited.selectionStart, edited.selectionEnd]).toEqual([2, 4]);
    });

    it.each([
      ['u1', 'Deleted', DELETE],
      ['u2', 'Hidden', 'conversations.message.hide'],
    ] as const)(
      'keeps the focus at a message whose button goes with its text (%s, %s)',
      async (userId, state, button) => {
        const { live, shown, messages, wait, box } = await open(userId, {
          stored: { ...conversation, canHideMessages: true },
        });
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        const change = async (gone: ConversationMessage[]) => {
          shown.stored = { ...shown.stored, messages: gone };
          live.send({
            name: 'messageChanged',
            data: { conversationId: 'c1', messageId: 'm1', change: state },
          });
          await wait(300);
        };
        buttonIn(messages()[0], button)!.focus();
        await change([{ ...fromGuardian, state, text: null }, fromSupervisor]);
        expect(buttonIn(messages()[0], button)).toBeUndefined();
        expect(document.activeElement).toBe(
          messages()[0].querySelector('app-conversation-message'),
        );
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });

        box().focus();
        await change(shown.stored.messages.map((m) => ({ ...m, state, text: null })));
        expect(messages()[1].textContent).toContain('conversations.message.');
        expect(document.activeElement).toBe(box());
      },
    );

    describe('when they cancel Delete or Hide', () => {
      async function cancel(
        userId: 'u1' | 'u2',
        button: string,
        options: { state?: 'Deleted' | 'Hidden'; meanwhile?: (box: HTMLElement) => void } = {},
      ) {
        const screen = await open(userId, { stored: { ...conversation, canHideMessages: true } });
        const { shown, live, messages, wait, box, click } = screen;
        const opener = buttonIn(messages()[0], button)!;
        opener.focus();
        opener.click();
        await wait(1000);
        const dialog = document.querySelector<HTMLElement>('mat-dialog-container')!;
        expect(dialog.contains(document.activeElement)).toBe(true);
        const { state } = options;
        if (state) {
          shown.stored = {
            ...shown.stored,
            messages: [{ ...fromGuardian, state, text: null }, fromSupervisor],
          };
          live.send({
            name: 'messageChanged',
            data: { conversationId: 'c1', messageId: 'm1', change: state },
          });
          await wait(300);
          expect(opener.isConnected).toBe(false);
          expect(dialog.contains(document.activeElement)).toBe(true);
        }
        options.meanwhile?.(box());
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        await click('common.cancel', dialog);
        await wait(1000);
        expect(document.querySelector('mat-dialog-container')).toBeNull();
        return { ...screen, opener, focus };
      }

      it.each([
        ['u1', 'Deleted', DELETE],
        ['u2', 'Hidden', 'conversations.message.hide'],
      ] as const)(
        'has the focus at the message when it is gone meanwhile (%s, %s)',
        async (userId, state, button) => {
          const { messages, focus } = await cancel(userId, button, { state });
          expect(document.activeElement).toBe(
            messages()[0].querySelector('app-conversation-message'),
          );
          expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
        },
      );

      it('has it at the button when that is still there', async () => {
        const { opener } = await cancel('u1', DELETE);
        expect(document.activeElement).toBe(opener);
      });

      it('leaves it where it went meanwhile', async () => {
        const { box } = await cancel('u1', DELETE, {
          state: 'Deleted',
          meanwhile: (reply) => reply.focus(),
        });
        expect(document.activeElement).toBe(box());
      });
    });

    it('leaves an error on a message until that message changes or the person acts', async () => {
      const { post, click, messages, wait } = await open('u1', {
        api: {
          edit: () => throwError(() => ({ status: 503, code: 'unexpected', title: '' })),
        },
      });
      const alert = () => messages()[0].querySelector('[role="alert"]');
      await click(EDIT, messages()[0]);
      const box = messages()[0].querySelector('textarea')!;
      box.value = 'Better';
      box.dispatchEvent(new Event('input'));
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await wait();
      expect(alert()!.textContent).toContain('errors.unavailable');

      await post(written('m3'));
      await post(written('m3'), written('m4'));
      expect(messages()).toHaveLength(4);
      expect(alert()!.textContent).toContain('errors.unavailable');

      await click('common.cancel', messages()[0]);
      await click(EDIT, messages()[0]);
      expect(alert()).toBeNull();
    });

    it('leaves the notice of a lost edit until the person asks for the conversation again', async () => {
      const { live, shown, click, messages, wait } = await open('u1');
      const alert = () => messages()[0].querySelector('[role="alert"]');
      const gone = { ...fromGuardian, state: 'Hidden' as const, text: null };
      const lost = (...more: ConversationMessage[]) => ({
        ...conversation,
        messages: [gone, fromSupervisor, ...more],
      });
      await click(EDIT, messages()[0]);
      shown.stored = lost();
      live.send({
        name: 'messageChanged',
        data: { conversationId: 'c1', messageId: 'm1', change: 'Hidden' },
      });
      await wait(300);
      expect(alert()!.textContent).toContain('conversations.message.editLost.Hidden');

      shown.stored = lost(written('m3'));
      live.send(posted('m3'));
      await wait(300);
      expect(messages()).toHaveLength(3);
      expect(alert()!.textContent).toContain('conversations.message.editLost.Hidden');

      await click('conversations.conversation.refresh');
      expect(alert()).toBeNull();
    });

    it('takes the error away when that message itself is changed elsewhere', async () => {
      const { live, shown, click, messages, wait } = await open('u1', {
        api: { edit: () => throwError(() => ({ status: 503, code: 'unexpected', title: '' })) },
      });
      await click(EDIT, messages()[0]);
      const box = messages()[0].querySelector('textarea')!;
      box.value = 'Better';
      box.dispatchEvent(new Event('input'));
      messages()[0].querySelector('form')!.dispatchEvent(new Event('submit'));
      await wait();
      shown.stored = {
        ...conversation,
        messages: [
          { ...fromGuardian, text: 'Elsewhere', state: 'Edited', editedAt: at },
          fromSupervisor,
        ],
      };
      live.send({
        name: 'messageChanged',
        data: { conversationId: 'c1', messageId: 'm1', change: 'Edited' },
      });
      await wait(300);
      expect(messages()[0].textContent).not.toContain('errors.unavailable');
      expect(messages()[0].textContent).toContain('conversations.message.changedMeanwhile');
      expect(messages()[0].querySelector('textarea')!.value).toBe('Better');
      expect(buttonIn(messages()[0], DELETE)).toBeUndefined();
    });
  });

  describe('the place on the page', () => {
    /** A screen 600 px high. The title takes 100, each message 200 (or its height below), and the form follows. */
    function layOut(el: HTMLElement, heights: Record<string, number> = {}) {
      const page = { scrollY: 0, heights };
      const noticeHeight = () =>
        el.querySelector('app-live-notice')?.textContent!.trim() ? 50 : 0;
      vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        let top = 100 + noticeHeight() - page.scrollY;
        for (const item of el.querySelectorAll<HTMLElement>('.messages > li')) {
          const height = page.heights[item.dataset['id']!] ?? 200;
          if (item === this) return { top, bottom: top + height, height } as DOMRect;
          top += height;
        }
        return { top, bottom: top + 300, height: 300 } as DOMRect;
      });
      const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(((o: ScrollToOptions) => {
        page.scrollY += o.top!;
      }) as typeof window.scrollBy);
      return { page, scrollBy };
    }
    const long = withMessages(written('m3'), written('m4'), written('m5'));

    it('stays where it is for someone who reads further up, who gets a button', async () => {
      const { el, live, shown, wait, messages } = await open('u1', { stored: long });
      const { page, scrollBy } = layOut(el);
      page.scrollY = 150;
      shown.stored = { ...long, messages: [...long.messages, written('m6'), written('m7')] };
      live.send(posted('m7'));
      await wait(300);
      expect(scrollBy).not.toHaveBeenCalled();
      const button = buttonIn(el, TO_NEW)!;
      expect(button).toBeDefined();

      const scrolled: string[] = [];
      messages().forEach((m) => {
        m.scrollIntoView = () => scrolled.push(m.dataset['id']!);
      });
      button.focus();
      button.click();
      await wait();
      expect(scrolled).toEqual(['m6']);
      expect(document.activeElement).toBe(messages()[5].querySelector('app-conversation-message'));
      expect(buttonIn(el, TO_NEW)).toBeUndefined();
    });

    it('takes the button away once they come to the new message themselves', async () => {
      const { el, live, shown, wait, messages } = await open('u2', { stored: long });
      layOut(el);
      shown.stored = { ...long, messages: [...long.messages, written('m6', fromGuardian)] };
      live.send(posted('m6'));
      await wait(300);
      expect(buttonIn(el, TO_NEW)).toBeDefined();
      intersect(messages()[5], 0.1);
      await wait();
      expect(buttonIn(el, TO_NEW)).toBeDefined();
      intersect(messages()[5], 1);
      await wait();
      expect(buttonIn(el, TO_NEW)).toBeUndefined();
    });

    it.each([true, false])(
      'keeps the focus when that button goes away, and leaves it elsewhere (%s)',
      async (onButton) => {
        const { el, live, shown, wait, messages, box } = await open('u1', { stored: long });
        layOut(el);
        shown.stored = { ...long, messages: [...long.messages, written('m6')] };
        live.send(posted('m6'));
        await wait(300);
        const button = buttonIn(el, TO_NEW)!;
        (onButton ? button : box()).focus();
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        intersect(messages()[5], 1);
        await wait();
        expect(button.isConnected).toBe(false);
        if (onButton) {
          expect(document.activeElement).toBe(
            messages()[5].querySelector('app-conversation-message'),
          );
          expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
        } else {
          expect(document.activeElement).toBe(box());
          expect(focus).not.toHaveBeenCalled();
        }
      },
    );

    it.each([true, false])(
      'stays at the end for someone who is there, with no button (canWrite: %s)',
      async (canWrite) => {
        const { el, live, shown, wait } = await open('u1', { stored: { ...long, canWrite } });
        const { page } = layOut(el);
        page.scrollY = 700;
        shown.stored = { ...long, canWrite, messages: [...long.messages, written('m6')] };
        live.send(posted('m6'));
        await wait(300);
        expect(page.scrollY).toBe(900);
        expect(buttonIn(el, TO_NEW)).toBeUndefined();
      },
    );

    it('stays the same when a message further up grows or the notice comes and goes', async () => {
      const { el, live, shown, wait } = await open('u1', { stored: long });
      const { page } = layOut(el);
      // The third message is the first in sight.
      page.scrollY = 550;
      // The first one grows with the render that shows the change.
      Object.defineProperty(page, 'heights', {
        get: () => (el.textContent!.includes('Longer') ? { m1: 260 } : {}),
      });
      live.send({
        name: 'messageChanged',
        data: { conversationId: 'c1', messageId: 'm1', change: 'Edited' },
      });
      shown.stored = {
        ...long,
        messages: long.messages.map((m) =>
          m.id === 'm1' ? { ...m, text: 'Longer', state: 'Edited' as const, editedAt: at } : m,
        ),
      };
      await wait(300);
      expect(page.scrollY).toBe(610);

      live.problem.set('down');
      await wait();
      expect(page.scrollY).toBe(660);
      live.problem.set(null);
      await wait();
      expect(page.scrollY).toBe(610);
    });

    it('does not move away from a message that is being edited', async () => {
      const { el, live, shown, wait, click, messages } = await open('u1', { stored: long });
      const { page, scrollBy } = layOut(el, { m1: 100, m2: 100, m3: 100, m4: 100, m5: 50 });
      await click(EDIT, messages()[0]);
      messages()[0].querySelector('textarea')!.focus();
      shown.stored = { ...long, messages: [...long.messages, written('m6')] };
      live.send(posted('m6'));
      await wait(300);
      expect(scrollBy).not.toHaveBeenCalled();
      expect(page.scrollY).toBe(0);
    });
  });

  describe('typing', () => {
    const says = (typing: Partial<LiveTyping>) =>
      ({
        name: 'typing',
        data: { conversationId: 'c1', role: 'Guardian', forSeconds: 6, ...typing },
      }) as const;
    const line = (el: HTMLElement) =>
      el
        .querySelector('app-typing-line')!
        .textContent!.replace(/[\u2068\u2069]/g, '')
        .trim();

    it('is told while the person types, at most every 3 seconds, and not for an empty box', async () => {
      const { typing, type, box, wait } = await open('u1');
      box().focus();
      type('#reply', '   ');
      expect(typing).not.toHaveBeenCalled();

      for (let ms = 0; ms < 7000; ms += 500) {
        type('#reply', `Text ${ms}`);
        await wait(500);
      }
      expect(typing).toHaveBeenCalledTimes(3);
      expect(typing).toHaveBeenLastCalledWith('c1');
      await wait(60_000);
      expect(typing).toHaveBeenCalledTimes(3);
    });

    it('is told at once for the next message, and does not come after the one that was sent', async () => {
      const pending = new Subject<void>();
      const typing = vi.fn(() => pending);
      const { type, el, wait } = await open('u1', {
        api: { typing, reply: () => of(written('m3', fromGuardian)) },
      });
      type('#reply', 'One');
      expect(pending.observed).toBe(true);
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      expect(pending.observed).toBe(false);
      await wait();
      type('#reply', 'Two');
      expect(typing).toHaveBeenCalledTimes(2);
    });

    it('goes on when it cannot be told', async () => {
      const typing = vi.fn(() => throwError(() => ({ status: 503, code: 'x', title: '' })));
      const { type, wait, box } = await open('u1', { api: { typing } });
      type('#reply', 'One');
      await wait(3000);
      type('#reply', 'One two');
      expect(typing).toHaveBeenCalledTimes(2);
      expect(box().value).toBe('One two');
    });

    it('names the guardians to staff, each until it is not said again', async () => {
      const { live, el, wait } = await open('u2');
      const typist = { userId: 'u1', name: ahmed.name, nameEn: ahmed.nameEn };
      live.send(says({ ...typist, conversationId: 'c2' }));
      await wait();
      expect(line(el)).toBe('');

      live.send(says(typist));
      await wait();
      expect(line(el)).toBe('Ahmed Ali');
      live.send(says({ userId: 'u3', name: 'هند سالم', nameEn: null }));
      await wait(4000);
      expect(line(el)).toBe('Ahmed Ali and هند سالم');
      live.send(says(typist));
      await wait(2000);
      expect(line(el)).toBe('Ahmed Ali');
      await wait(4000);
      expect(line(el)).toBe('');
    });

    it('ends when they stop, and not with a message they wrote before', async () => {
      const { live, shown, el, wait } = await open('u2');
      const typist = { userId: 'u1', name: 'أحمد علي' };
      live.send(says({ ...typist, forSeconds: 60 }));
      live.send(says({ userId: 'u3', name: 'هند سالم', forSeconds: 60 }));
      await wait();
      expect(line(el)).toBe('أحمد علي and هند سالم');
      live.send(says({ ...typist, forSeconds: 0 }));
      await wait();
      expect(line(el)).toBe('هند سالم');

      // They write the next one before the last is read.
      shown.stored = withMessages(written('m3', fromGuardian));
      live.send(posted('m3'));
      live.send(says({ ...typist, forSeconds: 60 }));
      await wait(300);
      expect(el.querySelectorAll('.messages > li')).toHaveLength(3);
      expect(line(el)).toBe('هند سالم and أحمد علي');
    });

    it('goes on for a guardian while another Supervisor still writes', async () => {
      const { live, el, wait, post } = await open('u1');
      live.send(says({ role: 'Supervisor', forSeconds: 60 }));
      await post(written('m3'));
      expect(line(el)).toBe('conversations.typing.supervisor');
      live.send(says({ role: 'Supervisor', forSeconds: 0 }));
      await wait();
      expect(line(el)).toBe('');
    });

    it('tells a guardian only that the Supervisor writes, never another guardian', async () => {
      const { live, el, wait } = await open('u1');
      const place = el.querySelector('app-typing-line');
      live.send(says({ userId: 'u3', name: 'هند سالم' }));
      await wait();
      expect(line(el)).toBe('');
      live.send(says({ role: 'Supervisor', forSeconds: 60 }));
      await wait();
      expect(line(el)).toBe('conversations.typing.supervisor');
      live.send(says({ role: 'Supervisor', forSeconds: 0 }));
      await wait();
      expect(line(el)).toBe('');
      // The place it takes is always there.
      expect(el.querySelector('app-typing-line')).toBe(place);
    });
  });

  describe('for staff', () => {
    const withStaffData: ConversationDetails = {
      ...conversation,
      presence: [ahmed, hind],
      messages: [fromGuardian, { ...fromSupervisor, readBy: [] }],
    };

    it('shows which guardians are online and when the others were, and follows it live', async () => {
      const { live, el, wait } = await open('u2', { stored: withStaffData });
      const people = () =>
        [...el.querySelectorAll('app-presence-list p')].map((p) => p.textContent);
      expect(people()[0]).toContain('Ahmed Ali');
      expect(people()[0]).toContain('conversations.presence.lastSeen');
      expect(people()[0]).toContain('22/12/2026 09:15');
      expect(people()[1]).toContain('هند سالم');
      expect(people()[1]).toContain('conversations.presence.online');

      live.send({ name: 'presence', data: { ...ahmed, isOnline: true, lastSeenAt: null } });
      live.send({ name: 'presence', data: { ...hind, isOnline: false, lastSeenAt: at } });
      // Of another child.
      live.send({ name: 'presence', data: { ...hind, userId: 'u9', name: 'غيرها' } });
      await wait();
      expect(people()).toHaveLength(2);
      expect(people()[0]).toContain('conversations.presence.online');
      expect(people()[1]).toContain('22/12/2026 12:00');
    });

    it('shows nothing for what the API leaves out', async () => {
      const { live, el, wait } = await open('u2', {});
      live.send({ name: 'presence', data: hind });
      live.send({
        name: 'messagesRead',
        data: { conversationId: 'c1', messageId: 'm2', ...reader('u1', at) },
      });
      await wait();
      expect(el.querySelector('app-presence-list')).toBeNull();
      expect(el.querySelector('.read')).toBeNull();
    });

    it('says of a guardian who never was online that they were not seen yet', async () => {
      const { el } = await open('u2', {
        stored: { ...withStaffData, presence: [{ ...ahmed, lastSeenAt: null }, hind] },
      });
      const people = [...el.querySelectorAll('app-presence-list p')];
      expect(people).toHaveLength(2);
      expect(people[0].textContent).toContain('Ahmed Ali');
      expect(people[0].textContent).toContain('conversations.presence.never');
      expect(people[0].textContent).not.toContain('conversations.presence.lastSeen');
      expect(people[0].querySelector('time')).toBeNull();
      expect(people[1].textContent).not.toContain('conversations.presence.never');
    });

    const reader = (userId: string, readAt: string) => ({
      userId,
      name: userId === 'u1' ? 'أحمد علي' : 'هند سالم',
      nameEn: null,
      readAt,
    });

    it('says that a former guardian read it once their account was erased', async () => {
      const translate = vi.spyOn(TranslocoService.prototype, 'translate');
      const erased = { userId: 'u1', name: null, nameEn: null, readAt: at };
      const { messages } = await open('u2', {
        stored: {
          ...conversation,
          messages: [fromGuardian, { ...fromSupervisor, readBy: [erased] }],
        },
      });
      expect(messages()[1].querySelectorAll('.read')).toHaveLength(1);
      expect(translate.mock.calls.map(([key]) => key)).toContain('common.formerGuardian');
      expect(messages()[1].textContent).not.toContain('null');
    });

    it('shows who read each message of their side and when, and follows it live', async () => {
      const [first, second] = [written('m3'), written('m4')].map((m) => ({ ...m, readBy: [] }));
      const { live, wait, messages, load } = await open('u2', {
        stored: {
          ...conversation,
          messages: [
            fromGuardian,
            { ...fromSupervisor, readBy: [reader('u1', '2026-12-21T09:00:00Z')] },
            first,
            second,
          ],
        },
      });
      load.mockClear();
      const reads = () => messages().map((m) => [...m.querySelectorAll('.read')].length);
      expect(reads()).toEqual([0, 1, 0, 0]);
      expect(messages()[1].textContent).toContain('21/12/2026 12:00');

      const told = { conversationId: 'c1', messageId: 'm3', ...reader('u1', at) };
      live.send({ name: 'messagesRead', data: told });
      live.send({ name: 'messagesRead', data: told });
      live.send({ name: 'messagesRead', data: { ...told, conversationId: 'c2', messageId: 'm4' } });
      await wait();
      expect(reads()).toEqual([0, 1, 1, 0]);
      // Read before: that time stays.
      expect(messages()[1].textContent).toContain('21/12/2026 12:00');
      expect(messages()[2].textContent).toContain('22/12/2026 12:00');
      live.send({ name: 'messagesRead', data: { ...told, messageId: 'm4', ...reader('u3', at) } });
      await wait();
      expect(reads()).toEqual([0, 2, 2, 1]);
      expect(load).not.toHaveBeenCalled();
    });

    it.each(['u1', 'u2'] as const)(
      'finds out whose side they are on with the next reload when it could not at first (%s)',
      async (userId) => {
        const children = [{ studentId: userId === 'u1' ? 's1' : 's9' }];
        const myChildren = vi
          .fn<(quiet: boolean) => Observable<unknown>>(() => of(children))
          .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'x', title: '' })));
        const { el, live, wait, messages, read } = await open(userId, {
          stored: withStaffData,
          permissions: [CP.myChildrenView, CP.studentsView],
          api: { myChildren },
        });
        intersect(messages()[1], 1);
        await wait();
        expect(el.querySelector('app-conversation-status')).toBeNull();
        expect(read).toHaveBeenCalledExactlyOnceWith('c1', 'm2');

        live.send(connected);
        await wait(300);
        expect(myChildren.mock.calls).toEqual([[false], [true]]);
        expect(el.querySelector('app-conversation-status')).not.toBeNull();
        expect(read).toHaveBeenCalledTimes(1);
        expect(!!el.querySelector('app-presence-list')).toBe(userId === 'u2');

        live.send(connected);
        await wait(300);
        expect(myChildren).toHaveBeenCalledTimes(2);
      },
    );

    it('keeps nothing of what is told while no answer is on its way', async () => {
      const { fixture, live, wait } = await open('u2', { stored: withStaffData });
      for (let i = 0; i < 3; i++) live.send({ name: 'presence', data: hind });
      await wait();
      expect(fixture.componentInstance['toldMeanwhile']).toHaveLength(0);
    });

    it('does not say that a message was read that was gone by then', async () => {
      const gone = { ...written('m3'), state: 'Deleted' as const, text: null, readBy: [] };
      const last = { ...written('m4'), readBy: [] };
      const { live, wait, messages } = await open('u2', {
        stored: { ...conversation, messages: [fromGuardian, gone, last] },
      });
      const told = { conversationId: 'c1', messageId: 'm4', ...reader('u1', at) };
      live.send({ name: 'messagesRead', data: told });
      await wait();
      expect(messages().map((m) => m.querySelectorAll('.read').length)).toEqual([0, 0, 1]);
    });

    it('keeps what was told while an older answer was on its way', async () => {
      const { live, wait, load, el } = await open('u2', { stored: withStaffData });
      const answer = new Subject<ConversationDetails>();
      load.mockReturnValueOnce(answer);
      live.send(posted('m3'));
      await wait(300);
      live.send({ name: 'presence', data: { ...hind, isOnline: false, lastSeenAt: at } });
      live.send({
        name: 'messagesRead',
        data: { conversationId: 'c1', messageId: 'm2', ...reader('u3', at) },
      });
      answer.next({ ...withStaffData });
      answer.complete();
      await wait();
      expect(el.querySelectorAll('.read')).toHaveLength(1);
      expect(el.querySelector('app-presence-list')!.textContent).not.toContain('presence.online');
    });

    it('says that they read too, which marks their notifications of the conversation', async () => {
      const { read, messages, wait } = await open('u2');
      await wait();
      expect(read).not.toHaveBeenCalled();
      intersect(messages()[1], 1);
      await wait(1000);
      expect(read).toHaveBeenCalledExactlyOnceWith('c1', 'm2');
    });
  });

  describe('for a guardian', () => {
    let visibility: DocumentVisibilityState;
    const setVisibility = (state: DocumentVisibilityState) => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    beforeEach(() => {
      visibility = 'visible';
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    });

    it('shows no online state, last seen or read marks, even when they are given', async () => {
      const { el, live, wait } = await open('u1', {
        stored: {
          ...conversation,
          presence: [ahmed, hind, { ...hind, userId: 'u4', isOnline: false }],
          messages: conversation.messages.map((m) => ({
            ...m,
            readBy: [{ userId: 'u3', name: 'هند سالم', nameEn: null, readAt: at }],
          })),
        },
      });
      live.send({ name: 'presence', data: { ...ahmed, isOnline: true } });
      live.send({
        name: 'messagesRead',
        data: {
          conversationId: 'c1',
          messageId: 'm2',
          userId: 'u9',
          name: 'x',
          nameEn: null,
          readAt: at,
        },
      });
      await wait();
      expect(el.querySelector('app-presence-list')).toBeNull();
      expect(el.textContent).not.toMatch(/conversations\.(presence|message\.readBy)/);
      expect(el.textContent).not.toContain('هند سالم');
    });

    it('says that they read the newest message once it is on the screen, one time', async () => {
      const { read, messages, wait, live } = await open('u1');
      await wait();
      expect(read).not.toHaveBeenCalled();
      intersect(messages()[1], 0.3);
      await wait();
      expect(read).not.toHaveBeenCalled();
      intersect(messages()[1], 0.6);
      await wait();
      expect(read).toHaveBeenCalledExactlyOnceWith('c1', 'm2');

      intersect(messages()[1], 0);
      intersect(messages()[1], 1);
      live.send(connected);
      await wait(1000);
      expect(read).toHaveBeenCalledTimes(1);
    });

    it('counts a message longer than the screen when it fills half of it', async () => {
      const { read, messages, wait } = await open('u1');
      intersect(messages()[1], 0.1, 2000);
      await wait();
      expect(read).not.toHaveBeenCalled();
      intersect(messages()[1], 0.2, 2000);
      await wait();
      expect(read).toHaveBeenCalledTimes(1);
    });

    it('waits for a new message to be on the screen too', async () => {
      const { read, messages, wait, post } = await open('u1');
      intersect(messages()[1], 1);
      await wait();
      await post(written('m3'));
      expect(read).toHaveBeenCalledTimes(1);
      intersect(messages()[2], 1);
      await wait();
      expect(read).toHaveBeenCalledTimes(2);
      expect(read).toHaveBeenLastCalledWith('c1', 'm3');
      expect(watchedElements()).toBe(3);
    });

    it('says it of a message that is shown while newer ones are still below it', async () => {
      const { read, messages, wait } = await open('u1', {
        stored: withMessages(written('m3'), written('m4')),
      });
      intersect(messages()[0], 1);
      intersect(messages()[1], 1);
      await wait();
      expect(read).toHaveBeenLastCalledWith('c1', 'm2');
      intersect(messages()[2], 0.3);
      await wait();
      expect(read).not.toHaveBeenCalledWith('c1', 'm3');

      intersect(messages()[2], 1);
      await wait();
      expect(read).toHaveBeenLastCalledWith('c1', 'm3');
      expect(read).not.toHaveBeenCalledWith('c1', 'm4');

      // Back up: they have read further than this.
      const count = read.mock.calls.length;
      intersect(messages()[2], 0);
      await wait();
      expect(read).toHaveBeenCalledTimes(count);
    });

    it('says it once for all that is shown while it is being said', async () => {
      const said = new Subject<void>();
      const { read, messages, wait } = await open('u1', {
        stored: withMessages(written('m3'), written('m4')),
      });
      read.mockReturnValueOnce(said);
      for (const message of messages()) {
        intersect(message, 1);
        await wait();
      }
      expect(read.mock.calls).toEqual([['c1', 'm1']]);
      said.next();
      said.complete();
      await wait();
      expect(read.mock.calls).toEqual([
        ['c1', 'm1'],
        ['c1', 'm4'],
      ]);
    });

    it('does not wait for ever for an answer before it says the next', async () => {
      const { read, messages, wait } = await open('u1');
      read.mockReturnValueOnce(new Subject<void>());
      intersect(messages()[0], 1);
      await wait(30_000);
      intersect(messages()[1], 1);
      await wait();
      expect(read.mock.calls).toEqual([
        ['c1', 'm1'],
        ['c1', 'm2'],
      ]);
    });

    describe('when more is shown while it is being said', () => {
      /** The first message is being said, and has no answer yet. */
      async function saying() {
        const said = new Subject<void>();
        const screen = await open('u1', { stored: withMessages(written('m3'), written('m4')) });
        const { read, messages, wait } = screen;
        read.mockReturnValueOnce(said);
        const show = async (index: number, ratio = 1) => {
          intersect(messages()[index], ratio);
          await wait();
        };
        await show(0);
        expect(read.mock.calls).toEqual([['c1', 'm1']]);
        return { ...screen, said, show };
      }
      const failure = { status: 503, code: 'x', title: '' };

      it.each(['fails', 'is not answered'])('says that next when the first %s', async (how) => {
        const { read, said, show, wait } = await saying();
        await show(2);
        if (how === 'fails') said.error(failure);
        await wait(how === 'fails' ? 0 : 30_000);
        expect(read.mock.calls).toEqual([
          ['c1', 'm1'],
          ['c1', 'm3'],
        ]);
      });

      it.each(['back up', 'in another tab'])(
        'says how far they came, also when they are %s by then',
        async (where) => {
          const { read, said, show, wait } = await saying();
          await show(3);
          if (where === 'back up') {
            await show(3, 0);
            await show(1);
          } else {
            setVisibility('hidden');
            await wait();
          }
          said.complete();
          await wait();
          expect(read.mock.calls).toEqual([
            ['c1', 'm1'],
            ['c1', 'm4'],
          ]);
        },
      );

      it('says it at once when the page is left, one time', async () => {
        const { read, said, show, fixture } = await saying();
        await show(2);
        fixture.destroy();
        const calls = [
          ['c1', 'm1'],
          ['c1', 'm3'],
        ];
        expect(read.mock.calls).toEqual(calls);
        // The first is not cut off, and its answer changes nothing.
        expect(said.observed).toBe(true);
        said.complete();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(read.mock.calls).toEqual(calls);
      });

      it.each(['succeeds', 'fails'])(
        'says it at once when another conversation is opened, which a late answer leaves alone (%s)',
        async (how) => {
          const { read, said, show, shown, fixture, wait } = await saying();
          await show(2);
          shown.stored = { ...conversation, id: 'c2', messages: [written('n1'), written('n2')] };
          const saidOfNext = new Subject<void>();
          read.mockReturnValueOnce(of(undefined)).mockReturnValueOnce(saidOfNext);
          fixture.componentRef.setInput('id', 'c2');
          await wait();
          const calls = [
            ['c1', 'm1'],
            ['c1', 'm3'],
          ];
          expect(read.mock.calls).toEqual(calls);

          await show(0);
          await show(1);
          calls.push(['c2', 'n1']);
          expect(read.mock.calls).toEqual(calls);
          if (how === 'fails') said.error(failure);
          else said.complete();
          await wait();
          expect(read.mock.calls).toEqual(calls);
          saidOfNext.complete();
          await wait();
          expect(read.mock.calls).toEqual([...calls, ['c2', 'n2']]);
        },
      );

      it.each(['nothing more was shown', 'it was shown in a tab nobody sees'])(
        'says nothing more when the page is left and %s',
        async (what) => {
          const { read, show, fixture, wait } = await saying();
          if (what !== 'nothing more was shown') {
            setVisibility('hidden');
            await wait();
            await show(2);
          }
          fixture.destroy();
          expect(read).toHaveBeenCalledTimes(1);
        },
      );

      it('does not say the same again by itself when it fails', async () => {
        const { read, said, show, wait, live } = await saying();
        read.mockReturnValue(throwError(() => failure));
        said.error(failure);
        await wait(60_000);
        expect(read).toHaveBeenCalledTimes(1);

        // Told again after the next reload, also when it is no longer on the screen.
        await show(0, 0);
        read.mockClear();
        live.send(connected);
        await wait(60_000);
        expect(read.mock.calls).toEqual([['c1', 'm1']]);
      });
    });

    it('does not count what is in a tab nobody sees, until they come to it', async () => {
      const { read, messages, wait } = await open('u1');
      setVisibility('hidden');
      intersect(messages()[1], 1);
      await wait();
      expect(read).not.toHaveBeenCalled();
      setVisibility('visible');
      await wait();
      expect(read).toHaveBeenCalledExactlyOnceWith('c1', 'm2');
    });

    it('says it again later when it could not be said', async () => {
      const { read, messages, wait } = await open('u1');
      read.mockReturnValueOnce(throwError(() => ({ status: 503, code: 'x', title: '' })));
      intersect(messages()[1], 1);
      await wait(10_000);
      expect(read).toHaveBeenCalledTimes(1);
      setVisibility('hidden');
      await wait();
      setVisibility('visible');
      await wait();
      expect(read).toHaveBeenCalledTimes(2);
    });
  });

  describe('the connection', () => {
    const notice = (el: HTMLElement) => el.querySelector('app-live-notice')!;

    it('says quietly that it is down, until it is back; Refresh is always there', async () => {
      const { el, live, wait } = await open('u1');
      expect(notice(el).textContent!.trim()).toBe('');
      live.problem.set('down');
      await wait();
      expect(notice(el).querySelector('[role="status"]')!.textContent).toContain(
        'conversations.live.down',
      );
      expect(notice(el).querySelector('button')).toBeNull();
      expect(buttonIn(el, 'conversations.conversation.refresh')).toBeDefined();
      live.problem.set(null);
      await wait();
      expect(notice(el).textContent!.trim()).toBe('');
    });

    it('offers to go on here when another window took its place', async () => {
      const { el, live, wait, click } = await open('u1');
      live.problem.set('elsewhere');
      await wait();
      expect(notice(el).textContent).toContain('conversations.live.elsewhere');
      expect(buttonIn(el, 'conversations.conversation.refresh')).toBeDefined();
      buttonIn(el, 'conversations.live.resume')!.focus();
      await click('conversations.live.resume');
      expect(live.resume).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(notice(el));
    });

    describe('when a reply is answered after the page was left', () => {
      async function leave(stored = conversation) {
        const sent = new Subject<ConversationMessage>();
        const screen = await open('u1', { stored, api: { reply: () => sent } });
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
        screen.type('#reply', 'Mine');
        screen.el.querySelector('form')!.dispatchEvent(new Event('submit'));
        await screen.wait();
        screen.load.mockClear();
        screen.fixture.destroy();
        // Not cut off: that would abort the request.
        expect(sent.observed).toBe(true);
        return { ...screen, sent, navigate };
      }
      const mine = written('m3', fromGuardian);

      it.each([
        ['for the first time', conversation],
        ['after a reload brought it', withMessages(mine)],
      ])('does nothing more (shown %s)', async (_, stored) => {
        const { sent, load, navigate } = await leave(stored);
        sent.next(mine);
        sent.complete();
        // An error in an observer is thrown from a timer.
        await vi.advanceTimersByTimeAsync(60_000);
        expect(load).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      });

      it('does not take the next page away when it was refused', async () => {
        const { sent, navigate } = await leave();
        sent.error({ status: 404, code: 'x', title: '' });
        await vi.advanceTimersByTimeAsync(1000);
        expect(navigate).not.toHaveBeenCalled();
      });
    });

    it('is let go with the page, and so is everything that waits or watches', async () => {
      const removed = vi.spyOn(document, 'removeEventListener');
      const { fixture, live, wait, type, load } = await open('u1');
      type('#reply', 'One');
      live.send({
        name: 'typing',
        data: { conversationId: 'c1', role: 'Supervisor', forSeconds: 60 },
      });
      live.send(posted('m3'));
      await wait();
      expect(live.isUsed()).toBe(true);
      load.mockClear();
      fixture.destroy();
      expect(live.isUsed()).toBe(false);
      expect(watchedElements()).toBe(0);
      expect(removed).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
      await vi.advanceTimersByTimeAsync(120_000);
      expect(load).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
