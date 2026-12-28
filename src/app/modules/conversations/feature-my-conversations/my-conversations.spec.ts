import { of, throwError } from 'rxjs';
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

  it('keeps a closed conversation in the list, and never shows an overdue mark', async () => {
    const { el } = await render(MyConversations, {
      api: {
        mine: () =>
          of(pageOf({ ...item, status: 'Closed' }, { ...item, id: 'c2', isOverdue: true })),
      },
    });
    const entries = [...el.querySelectorAll('li')];
    expect(entries).toHaveLength(2);
    expect(entries[0].textContent).toContain('conversations.status.guardian.Closed');
    expect(entries[1].querySelectorAll('.tag')).toHaveLength(1);
    expect(el.textContent).not.toContain('overdue');
  });

  it('isolates the direction of the title and the name of the child', async () => {
    const { el } = await render(MyConversations, { api: { mine: () => of(pageOf(item)) } });

    expect(el.querySelector('li .title[dir="auto"]')?.textContent).toBe('Homework help');
    expect([...el.querySelectorAll('li bdi')].map((b) => b.textContent)).toContain('Layan Ahmed');
  });

  it('writes the title of a report discussion for its reader, and leaves the words of a person alone', async () => {
    const title = 'تقرير التقدّم · Progress report · 2026-10-01 – 2026-12-28';
    const { el } = await render(MyConversations, {
      api: {
        mine: () => of(pageOf({ ...item, kind: 'ReportDiscussion', title }, { ...item, title })),
      },
    });

    const titles = [...el.querySelectorAll('li .title')].map((t) => t.textContent);
    expect(titles).toEqual(['conversations.report.discussion', title]);
  });

  it('offers to ask a question, also when there are no conversations yet', async () => {
    const { el } = await render(MyConversations, { api: { mine: () => of(pageOf()) } });

    expect(el.textContent).toContain('conversations.mine.empty');
    expect(el.querySelector('a[href="/conversations/ask"]')).not.toBeNull();
  });

  it("shows each conversation with its own child's name", async () => {
    const omar = { id: 's2', fullNameAr: 'عمر أحمد', fullNameEn: 'Omar Ahmed' };
    const { el } = await render(MyConversations, {
      api: { mine: () => of(pageOf(item, { ...item, id: 'c2', student: omar })) },
    });

    const [first, second] = [...el.querySelectorAll('li')].map((e) => e.textContent!);
    expect(first).toContain('Layan Ahmed');
    expect(first).not.toContain('Omar Ahmed');
    expect(second).toContain('Omar Ahmed');
    expect(second).not.toContain('Layan Ahmed');
  });

  it('says that loading failed, not that there are none, and tries again', async () => {
    const mine = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })))
      .mockReturnValue(of(pageOf(item)));
    const { el, settle } = await render(MyConversations, { api: { mine } });
    expect(el.textContent).toContain('conversations.failed');
    expect(el.textContent).not.toContain('conversations.mine.empty');

    el.querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    expect(el.querySelectorAll('li')).toHaveLength(1);
    expect(el.textContent).not.toContain('conversations.failed');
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
