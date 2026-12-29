import { TestBed } from '@angular/core/testing';
import { ConfirmService } from '@shared';
import { of, throwError } from 'rxjs';
import { ConversationDetails, RequestedActivity } from '../data-access/models';
import {
  activityRequest,
  buttonIn,
  doneByAhmed,
  fileOf,
  photo,
  render,
  stubObjectUrls,
} from '../testing';
import { ConversationPage } from './conversation';

describe('the activities of an activity request', () => {
  const [looks, names] = activityRequest.activityRequest!.activities;

  /** What the API has; what is marked or taken off is in it from then on. */
  function api(over: Partial<ConversationDetails['activityRequest']> = {}) {
    const stored = {
      conversation: {
        ...activityRequest,
        activityRequest: { ...activityRequest.activityRequest!, ...over },
      } as ConversationDetails,
    };
    const set = (activity: RequestedActivity) => {
      const request = stored.conversation.activityRequest!;
      const activities = request.activities.map((a) => (a.id === activity.id ? activity : a));
      stored.conversation = {
        ...stored.conversation,
        activityRequest: { ...request, activities },
      };
      return activity;
    };
    return {
      stored,
      set,
      conversation: vi.fn(() => of(stored.conversation)),
      read: vi.fn(() => of(undefined)),
      attachment: vi.fn(() => of(new Blob(['x']))),
      markDone: vi.fn<(...args: unknown[]) => unknown>(() =>
        of(set({ ...names, done: { ...doneByAhmed, photo: null } })),
      ),
      removeDoneMark: vi.fn<(...args: unknown[]) => unknown>(() => {
        set({ ...looks, done: null });
        return of(undefined);
      }),
    };
  }
  const open = async (fake: ReturnType<typeof api>) => {
    stubObjectUrls();
    const screen = await render(ConversationPage, {
      userId: 'u1',
      isGuardian: true,
      inputs: { id: 'c1' },
      api: { myChildren: () => of([]), ...fake },
    });
    const items = () => [...screen.el.querySelectorAll<HTMLElement>('app-activity-item')];
    return { ...screen, items };
  };
  const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  it('are above the messages, with the objective, what to do and by when, and nothing to score', async () => {
    const { el, items } = await open(api());

    expect(items().map((i) => i.querySelector('h3')!.textContent)).toEqual([
      'Looks at people',
      'يسمي الأشياء',
    ]);
    expect(words(items()[1])).toContain('سموا الأشياء على العشاء');
    expect(words(items()[1])).toContain('conversations.activities.by');
    expect(words(items()[0])).not.toContain('conversations.activities.by ');
    const list = el.querySelector('app-activity-list')!;
    expect(
      list.compareDocumentPosition(el.querySelector('.messages')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(list.querySelector('input[type="number"], mat-slider, mat-select')).toBeNull();
  });

  it('say who did one and when, with the note and the photo, also as a line', async () => {
    const { el, items } = await open(api());

    const done = words(items()[0]);
    expect(done).toContain('conversations.activities.doneBy');
    expect(done).toContain('22/12/2026 12:00');
    expect(done).toContain('He did it twice');
    expect(items()[0].querySelector('img')).not.toBeNull();
    const line = el.querySelector('app-conversation-line')!;
    expect(line.textContent).toContain('conversations.activities.lines.ActivityDone');
    expect(line.textContent).toContain('He did it twice');
    expect(line.querySelector('img')).not.toBeNull();
  });

  it('are marked done by a guardian, with a note and one photo', async () => {
    const fake = api();
    const { items, press, type, pick, settle } = await open(fake);
    await press('conversations.activities.done', items()[1]);
    const picture = fileOf('dinner.png', 'image/png');
    type('textarea.note', ' It went well ');
    await pick(picture);
    expect(items()[1].querySelector('input[type="file"]')!.hasAttribute('multiple')).toBe(false);
    items()[1].querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    expect(fake.markDone).toHaveBeenCalledExactlyOnceWith('c1', 'a2', 'It went well', [picture]);
    expect(words(items()[1])).toContain('conversations.activities.doneBy');
    expect(buttonIn(items()[1], 'conversations.activities.done')).toBeUndefined();
  });

  it('are marked with neither, and take no file but an image', async () => {
    const fake = api();
    const { items, press, pick, settle } = await open(fake);
    await press('conversations.activities.done', items()[1]);
    await pick(fileOf('report.pdf', 'application/pdf'));
    expect(items()[1].textContent).toContain('conversations.files.photo.type');
    items()[1].querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(fake.markDone).toHaveBeenCalledExactlyOnceWith('c1', 'a2', '', []);
  });

  it('show the mark of who was first, and why the second one was refused', async () => {
    const fake = api();
    fake.markDone.mockImplementation(() => {
      fake.set({ ...names, done: { ...doneByAhmed, photo: null } });
      return throwError(() => ({
        status: 409,
        code: 'conversations.activity_requests.already_done',
      }));
    });
    const { items, press, settle } = await open(fake);
    await press('conversations.activities.done', items()[1]);
    items()[1].querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    expect(items()[1].querySelector('[role="alert"]')!.textContent).toBe(
      'conversations.errors.activity_requests.already_done',
    );
    expect(words(items()[1])).toContain('conversations.activities.doneBy');
  });

  it('lose the mark after a question, also one that another guardian set', async () => {
    const fake = api();
    const { items, press, settle } = await open(fake);
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValueOnce(false);
    await press('conversations.activities.undo', items()[0]);
    expect(fake.removeDoneMark).not.toHaveBeenCalled();

    ask.mockResolvedValueOnce(true);
    await press('conversations.activities.undo', items()[0]);
    await settle();
    expect(fake.removeDoneMark).toHaveBeenCalledExactlyOnceWith('c1', 'd1');
    expect(buttonIn(items()[0], 'conversations.activities.done')).toBeDefined();
  });

  it('have no button for who may not mark them, and say so when the IEP has ended', async () => {
    const { el, items } = await open(api({ canMark: false, isIepEnded: true }));

    expect(items().flatMap((i) => [...i.querySelectorAll('.mark, .undo')])).toEqual([]);
    expect(el.querySelector('app-activity-list .ended')!.textContent).toBe(
      'conversations.activities.ended',
    );
    expect(el.querySelector('#reply')).not.toBeNull();
  });

  it('are read again when another guardian marks one', async () => {
    const fake = api();
    const { items, live, settle } = await open(fake);
    fake.set({ ...names, done: { ...doneByAhmed, photo: null } });
    live.send({ name: 'activitiesChanged', data: { conversationId: 'c1' } });
    await vi.waitFor(async () => {
      await settle();
      expect(words(items()[1])).toContain('conversations.activities.doneBy');
    });
  });

  it('show also when the account of the guardian who marked one was erased since', async () => {
    const fake = api();
    const { el, items, live, settle } = await open(fake);
    fake.set({ ...names, done: { ...doneByAhmed, by: null, photo: null } });
    const { lines } = fake.stored.conversation;
    const line = { ...lines.find((l) => l.kind === 'ActivityDone')!, id: 'later', by: null };
    fake.stored.conversation = { ...fake.stored.conversation, lines: [...lines, line] };
    live.send({ name: 'activitiesChanged', data: { conversationId: 'c1' } });
    await vi.waitFor(async () => {
      await settle();
      expect(words(items()[1])).toContain('conversations.activities.doneBy');
    });
    expect(el.querySelectorAll('app-conversation-line')).toHaveLength(lines.length + 1);
  });

  it('count as read once the page shows them, without a message to name', async () => {
    const fake = api();
    fake.stored.conversation = { ...fake.stored.conversation, lines: [] };
    const { el, settle } = await open(fake);
    await settle();
    expect(el.textContent).toContain('conversations.conversation.noMessages');
    expect(fake.read).toHaveBeenCalledExactlyOnceWith('c1', null);
  });

  it('keep the conversation with its student: the Head Supervisor hides it, and does not move it', async () => {
    const fake = api({ canMark: false });
    fake.stored.conversation = { ...fake.stored.conversation, canActOnHistory: true };
    const { el } = await open(fake);
    expect(buttonIn(el, 'conversations.history.hide.action')).toBeDefined();
    expect(buttonIn(el, 'conversations.history.move.action')).toBeUndefined();
  });

  it('show a photo through the conversation, like the file of a message', async () => {
    const fake = api();
    await open(fake);
    expect(fake.attachment).toHaveBeenCalledWith('c1', photo.id);
  });
});
