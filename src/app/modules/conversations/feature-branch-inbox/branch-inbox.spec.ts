import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { item, pageOf, render } from '../testing';
import { BranchInbox } from './branch-inbox';

describe('BranchInbox', () => {
  it('lists the conversations of the active branch', async () => {
    const branchInbox = vi.fn(() => of(pageOf(item)));
    const { el } = await render(BranchInbox, { api: { branchInbox } });

    expect(branchInbox).toHaveBeenCalledExactlyOnceWith('ruh', { page: 1, pageSize: 20 });
    expect(el.querySelector('app-page-header')!.textContent).toContain('Riyadh');
    const row = el.querySelector('tbody tr')!;
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/conversations/c1');
    expect(row.textContent).toContain('Homework help');
    expect(row.textContent).toContain('Layan Ahmed');
    expect(row.textContent).toContain('conversations.kinds.Question');
    expect(row.textContent).toContain('conversations.status.staff.WaitingForSupervisor');
  });

  it('shows the not-found page to someone who is not a Supervisor of the branch', async () => {
    await render(BranchInbox, {
      api: { branchInbox: () => throwError(() => ({ status: 404, code: 'x', title: '' })) },
      providers: [{ provide: Router, useValue: { navigateByUrl: vi.fn() } }],
    });
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/not-found', {
      skipLocationChange: true,
    });
  });
});
