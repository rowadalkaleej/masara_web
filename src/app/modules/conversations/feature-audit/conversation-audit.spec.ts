import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { auditEntries, historyEntries, pagesAbove, removedReportEntry, render } from '../testing';
import { ConversationAudit } from './conversation-audit';

describe('ConversationAudit', () => {
  const open = (audit: unknown, providers = {}) =>
    render(ConversationAudit, { inputs: { id: 'c1' }, api: { audit }, ...providers });

  it('lists who did what and when, with the text before and after, read-only', async () => {
    const audit = vi.fn(() => of(auditEntries));
    const { el } = await open(audit);

    expect(audit).toHaveBeenCalledExactlyOnceWith('c1');
    const rows = [...el.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent!.trim()),
    );
    expect(rows).toEqual([
      [
        '21/12/2026 11:00',
        'Ahmed Ali',
        'conversations.audit.actions.Edited',
        'How can I help?',
        'How can I help at home?',
        'homework.png',
      ],
      [
        '21/12/2026 12:00',
        // No English name: the Arabic one is shown.
        'سارة خالد',
        'conversations.audit.actions.Hidden',
        'Rude words',
        '—',
        '—',
      ],
    ]);
    expect(el.querySelector('button, input, textarea')).toBeNull();
    expect(pagesAbove(el)).toEqual([
      ['nav.branchInbox', '/conversations/inbox'],
      ['conversations.audit.conversation', '/conversations/c1'],
    ]);
  });

  it('names a guardian whose account was erased by what they were', async () => {
    const { el } = await open(() => of([{ ...auditEntries[0], by: null }]));
    expect(el.querySelectorAll('tbody td')[1].textContent!.trim()).toBe('common.formerGuardian');
  });

  it('shows a deleted message with its text, and by its files when it had only those', async () => {
    const deleted = { ...auditEntries[1], action: 'Deleted' as const };
    const { el } = await open(() =>
      of([
        { ...deleted, id: 'e3', oldText: 'Never mind' },
        { ...deleted, id: 'e4', oldText: '', fileNames: ['homework.png', 'report.pdf'] },
      ]),
    );
    const [withText, filesOnly] = [...el.querySelectorAll('tbody tr')];
    expect(withText.textContent).toContain('conversations.audit.actions.Deleted');
    expect(withText.textContent).toContain('Never mind');
    const files = [...filesOnly.querySelectorAll('td:last-child bdi')].map((f) => f.textContent);
    expect(files).toEqual(['homework.png', 'report.pdf']);
  });

  it('shows who moved and hid the conversation and when, with the reason', async () => {
    const { el } = await open(() => of([auditEntries[0], ...historyEntries]));
    const headers = [...el.querySelectorAll('th')].map((th) => th.textContent!.trim());
    const reasonAt = headers.indexOf('conversations.audit.fields.reason');
    const [edited, moved, hidden] = [...el.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent!.trim()),
    );
    expect(moved.slice(0, 3)).toEqual([
      '22/12/2026 11:00',
      'Hind Salem',
      'conversations.audit.actions.ConversationMoved',
    ]);
    expect(moved[reasonAt]).toBe('Opened on the wrong child');
    expect(hidden[2]).toBe('conversations.audit.actions.ConversationHidden');
    expect(hidden[reasonAt]).toBe('Written by mistake');
    expect(edited[reasonAt]).toBe('—');
  });

  it('shows who removed a report and when, without a text or a reason', async () => {
    const { el } = await open(() => of([removedReportEntry]));
    const cells = [...el.querySelectorAll('tbody td')].map((cell) => cell.textContent!.trim());
    expect(cells).toEqual([
      '22/12/2026 13:00',
      'Hind Salem',
      'conversations.audit.actions.ReportRemoved',
      '—',
      '—',
      '—',
    ]);
  });

  it('says when nothing was changed', async () => {
    const { el } = await open(() => of([]));
    expect(el.textContent).toContain('conversations.audit.empty');
  });

  it.each([
    [403, 'conversations.audit.not_allowed', '/forbidden'],
    [404, 'conversations.conversations.not_found', '/not-found'],
  ])('answers a %i with the usual page', async (status, code, page) => {
    const refusal = () => throwError(() => ({ status, code, title: '' }));
    const navigateByUrl = vi.spyOn(Router.prototype, 'navigateByUrl').mockResolvedValue(true);
    await open(refusal);
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith(page, {
      skipLocationChange: true,
    });
    navigateByUrl.mockRestore();
  });

  it('offers another try when it could not be loaded', async () => {
    const audit = vi
      .fn(() => of(auditEntries))
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })));
    const { el, press } = await open(audit);
    expect(el.textContent).toContain('conversations.audit.failed');

    await press('conversations.retry');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(el.textContent).not.toContain('conversations.audit.failed');
  });
});
