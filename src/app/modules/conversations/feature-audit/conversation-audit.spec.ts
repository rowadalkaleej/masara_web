import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { auditEntries, buttonIn, render } from '../testing';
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
      ],
      // No English name: the Arabic one is shown.
      ['21/12/2026 12:00', 'سارة خالد', 'conversations.audit.actions.Hidden', 'Rude words', '—'],
    ]);
    expect(el.querySelector('button, input, textarea')).toBeNull();
    expect(buttonIn(el, 'conversations.audit.back')!.getAttribute('href')).toBe(
      '/conversations/c1',
    );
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
