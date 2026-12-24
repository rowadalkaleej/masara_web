import { of } from 'rxjs';
import { item, pageOf, render } from '../testing';
import { MyConversations } from './my-conversations';

describe('MyConversations', () => {
  it("lists the guardian's conversations with the child, kind, title and status", async () => {
    const { el } = await render(MyConversations, {
      api: {
        mine: () =>
          of(pageOf(item, { ...item, id: 'c2', title: 'Second', status: 'WaitingForGuardian' })),
      },
    });

    const entries = [...el.querySelectorAll('li')];
    expect(entries.map((e) => e.querySelector('a')!.getAttribute('href'))).toEqual([
      '/conversations/c1',
      '/conversations/c2',
    ]);
    expect(entries[0].textContent).toContain('Homework help');
    expect(entries[0].textContent).toContain('Layan Ahmed');
    expect(entries[0].textContent).toContain('conversations.kinds.Question');
    expect(entries[0].textContent).toContain('conversations.status.guardian.WaitingForSupervisor');
    expect(entries[1].textContent).toContain('conversations.status.guardian.WaitingForGuardian');
  });

  it('offers to ask a question, also when there are no conversations yet', async () => {
    const { el } = await render(MyConversations, { api: { mine: () => of(pageOf()) } });

    expect(el.textContent).toContain('conversations.mine.empty');
    expect(el.querySelector('a[href="/conversations/ask"]')).not.toBeNull();
  });

  it('opens the next page', async () => {
    const mine = vi.fn(() => of({ ...pageOf(item), totalCount: 21 }));
    const { el, settle } = await render(MyConversations, { api: { mine } });

    el.querySelector<HTMLButtonElement>('nav button:last-of-type')!.click();
    await settle();
    expect(mine).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
  });

  it('reads right to left in Arabic, with the Arabic name of the child', async () => {
    const { el } = await render(MyConversations, {
      api: { mine: () => of(pageOf(item)) },
      language: 'ar',
      translations: {
        conversations: {
          mine: { title: 'محادثاتي' },
          kinds: { Question: 'سؤال' },
          status: { guardian: { WaitingForSupervisor: 'بانتظار رد المشرف' } },
        },
      },
    });

    expect(document.documentElement.dir).toBe('rtl');
    expect(el.querySelector('h1')!.textContent).toBe('محادثاتي');
    const entry = el.querySelector('li')!.textContent;
    expect(entry).toContain('ليان أحمد');
    expect(entry).toContain('سؤال');
    expect(entry).toContain('بانتظار رد المشرف');
  });
});
