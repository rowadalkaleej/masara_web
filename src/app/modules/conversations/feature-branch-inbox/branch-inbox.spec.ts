import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConversationItem } from '../data-access/models';
import { item, pageOf, render, riyadh } from '../testing';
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

  it('isolates the direction of the title and the student name', async () => {
    const { el } = await render(BranchInbox, { api: { branchInbox: () => of(pageOf(item)) } });

    expect([...el.querySelectorAll('tbody bdi')].map((b) => b.textContent)).toEqual([
      'Homework help',
      'Layan Ahmed',
    ]);
  });

  it('opens the inbox of another branch when that one is active', async () => {
    const inboxes: Record<string, ConversationItem> = {
      ruh: item,
      jed: { ...item, id: 'c9', title: 'About the bus' },
    };
    const branchInbox = vi.fn((id: string) => of(pageOf(inboxes[id])));
    const { el } = await render(BranchInbox, {
      api: { branchInbox },
      branch: { ...riyadh, id: 'jed', code: 'JED', nameAr: 'جدة', nameEn: 'Jeddah' },
    });

    expect(branchInbox).toHaveBeenCalledExactlyOnceWith('jed', { page: 1, pageSize: 20 });
    expect(el.querySelector('app-page-header')!.textContent).toContain('Jeddah');
    expect(el.querySelector('tbody')!.textContent).toContain('About the bus');
    expect(el.querySelector('tbody')!.textContent).not.toContain('Homework help');
  });

  it('says that loading failed, not that the branch has none, and tries again', async () => {
    const branchInbox = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })))
      .mockReturnValue(of(pageOf(item)));
    const { el, settle } = await render(BranchInbox, { api: { branchInbox } });
    expect(el.textContent).toContain('conversations.failed');
    expect(el.textContent).not.toContain('conversations.inbox.empty');

    [...el.querySelectorAll('button')]
      .find((b) => b.textContent!.includes('conversations.retry'))!
      .click();
    await settle();
    expect(el.querySelector('tbody')!.textContent).toContain('Homework help');
    expect(el.textContent).not.toContain('conversations.failed');
  });

  it('asks for a branch when none is active, and does not say it has no conversations', async () => {
    const branchInbox = vi.fn();
    const { el } = await render(BranchInbox, { api: { branchInbox }, branch: null });

    expect(el.textContent).toContain('conversations.inbox.noBranch');
    expect(el.textContent).not.toContain('conversations.inbox.empty');
    expect(branchInbox).not.toHaveBeenCalled();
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
