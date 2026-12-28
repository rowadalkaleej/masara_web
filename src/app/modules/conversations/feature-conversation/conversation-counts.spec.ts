import { TestBed } from '@angular/core/testing';
import { NavBadgesService } from '@core';
import { ConfirmService } from '@shared';
import { of, throwError } from 'rxjs';
import { CP } from '../data-access/permissions';
import { conversation, intersect, render } from '../testing';
import { ConversationPage } from './conversation';

const guardian = { permissions: [CP.myChildrenView], isGuardian: true };
const staff = { permissions: [CP.studentsView] };

/** How often the menu counted again. */
async function open(
  who: { permissions: string[]; isGuardian?: boolean },
  api: Record<string, unknown> = {},
) {
  const load = vi.fn(() => of({}));
  const page = await render(ConversationPage, {
    ...who,
    inputs: { id: 'c1' },
    api: {
      conversation: () => of({ ...conversation, canClose: true }),
      myChildren: () => of([{ studentId: 's1', fullNameAr: '', fullNameEn: null }]),
      close: () => of(undefined),
      reply: () => of(conversation.messages[1]),
      ...api,
    },
    providers: [{ provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } }],
  });
  TestBed.inject(NavBadgesService).register(load);
  const read = async () => {
    intersect(page.el.querySelectorAll('ol > li')[1], 1);
    await page.settle();
  };
  const reply = async () => {
    page.type('#reply', 'Thank you.');
    await page.submit();
  };
  return { ...page, load, read, reply };
}

describe('the counts of the menu', () => {
  it('are read again at once when a guardian opened something new', async () => {
    const { load, read } = await open(guardian);
    expect(load).not.toHaveBeenCalled();
    await read();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('are not when the API did not learn of it', async () => {
    const { load, read } = await open(guardian, {
      read: () => throwError(() => ({ status: 503 })),
    });
    await read();
    expect(load).not.toHaveBeenCalled();
  });

  it('are read again when a Supervisor answered or closed one, not when they read it', async () => {
    const { load, read, reply, press } = await open(staff);
    await read();
    expect(load).not.toHaveBeenCalled();
    await reply();
    expect(load).toHaveBeenCalledTimes(1);
    await press('conversations.close.action');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('stay when a guardian writes: nothing they count changes', async () => {
    const { load, reply } = await open(guardian);
    await reply();
    expect(load).not.toHaveBeenCalled();
  });
});
