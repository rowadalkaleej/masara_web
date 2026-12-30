import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationItem, MySpecialEducationScope } from '../data-access/models';
import { CP } from '../data-access/permissions';
import { buttonIn, item, pageOf, render, riyadh } from '../testing';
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

  it.each([
    ['a Supervisor of the branch', { isHeadSupervisor: false, supervisorBranches: [riyadh] }, true],
    ['the Head Supervisor', { isHeadSupervisor: true, supervisorBranches: [] }, true],
    [
      'a Supervisor of another branch',
      { isHeadSupervisor: false, supervisorBranches: [{ ...riyadh, id: 'jed' }] },
      false,
    ],
    ['who only reads it', { isHeadSupervisor: false, supervisorBranches: [] }, false],
  ])('leads %s to a new conversation and a new activity request: %#', async (_, scope, isThere) => {
    const { el, settle } = await render(BranchInbox, {
      permissions: [CP.studentsView],
      api: { branchInbox: () => of(pageOf(item)), mySpecialEducationScope: () => of(scope) },
    });
    await settle();
    expect(!!el.querySelector('a[href="/conversations/new"]')).toBe(isThere);
    expect(!!el.querySelector('a[href="/conversations/activity-request"]')).toBe(isThere);
  });

  it('marks an overdue conversation beside its status, which stays as it is', async () => {
    const { el } = await render(BranchInbox, {
      api: { branchInbox: () => of(pageOf({ ...item, isOverdue: true })) },
    });
    const labels = [...el.querySelectorAll('tbody .tag')];
    expect(labels.map((l) => l.textContent!.trim())).toEqual([
      'conversations.status.staff.WaitingForSupervisor',
      'conversations.inbox.overdue',
    ]);
    // Told apart from the gold status next to it.
    expect(labels[1].classList).toContain('tag-problem');
  });

  it.each([
    ['one that is not overdue', { isOverdue: false }],
    ['one the API does not say it of', {}],
  ])('has no mark, nor a place for it, for %s', async (_, overdue) => {
    const { el } = await render(BranchInbox, {
      api: { branchInbox: () => of(pageOf({ ...item, ...overdue })) },
    });
    expect(el.querySelectorAll('tbody app-tag')).toHaveLength(1);
    expect(el.textContent).not.toContain('conversations.inbox.overdue');
  });

  it('makes room for the mark in the rows that have it, and in no other', async () => {
    const { el } = await render(BranchInbox, {
      api: {
        branchInbox: () =>
          of(
            pageOf(
              { ...item, isOverdue: true },
              { ...item, id: 'c2', isOverdue: false },
              { ...item, id: 'c3' },
            ),
          ),
      },
    });
    const rows = [...el.querySelectorAll('tbody tr.mat-mdc-row')];
    expect(rows.map((row) => row.querySelectorAll('.overdue').length)).toEqual([1, 0, 0]);
  });

  it('marks a hidden conversation in place of its status, and never as overdue', async () => {
    const { el } = await render(BranchInbox, {
      api: {
        branchInbox: () =>
          of(
            pageOf(
              { ...item, isHidden: true, isOverdue: true },
              { ...item, id: 'c2', isHidden: false, isOverdue: true },
              // Everyone but the Head Supervisor: the API does not send the field.
              { ...item, id: 'c3' },
            ),
          ),
      },
    });
    const rows = [...el.querySelectorAll('tbody tr.mat-mdc-row')];
    const status = 'conversations.status.staff.WaitingForSupervisor';
    expect(
      rows.map((row) => [...row.querySelectorAll('.tag')].map((l) => l.textContent!.trim())),
    ).toEqual([
      ['conversations.history.hidden.label'],
      [status, 'conversations.inbox.overdue'],
      [status],
    ]);
    expect(rows[0].querySelector('a')!.getAttribute('href')).toBe('/conversations/c1');
  });

  it('keeps a closed conversation in the list', async () => {
    const { el } = await render(BranchInbox, {
      api: { branchInbox: () => of(pageOf({ ...item, status: 'Closed', isOverdue: false })) },
    });
    const row = el.querySelector('tbody tr')!;
    expect(row.textContent).toContain('Homework help');
    expect(row.textContent).toContain('conversations.status.staff.Closed');
  });

  describe('the response time', () => {
    const OPEN = 'conversations.responseTime.title';
    const supervises = (...ids: string[]): MySpecialEducationScope => ({
      isHeadSupervisor: false,
      supervisorBranches: ids.map((id) => ({ ...riyadh, id })),
    });
    const inboxOf = (
      scope: MySpecialEducationScope,
      api: Partial<Record<keyof ConversationsApi, unknown>> = {},
    ) =>
      render(BranchInbox, {
        permissions: [CP.studentsView],
        api: {
          branchInbox: () => of(pageOf(item)),
          mySpecialEducationScope: () => of(scope),
          ...api,
        },
      });

    afterEach(() => TestBed.inject(MatDialog).closeAll());

    it.each([
      ['a Supervisor of the branch', supervises('ruh')],
      ['the Head Supervisor', { isHeadSupervisor: true, supervisorBranches: [] }],
    ])('is offered to %s', async (_, scope) => {
      const { el } = await inboxOf(scope);
      const entry = buttonIn(el.querySelector('app-page-header')!, OPEN)!;
      expect(entry.classList).toContain('mat-mdc-outlined-button');
    });

    it('is offered to a Supervisor of another branch, who gets the not-found page for the list', async () => {
      const navigateByUrl = vi.fn();
      const { el } = await render(BranchInbox, {
        permissions: [CP.studentsView],
        api: {
          branchInbox: () => throwError(() => ({ status: 404, code: 'x', title: '' })),
          mySpecialEducationScope: () => of(supervises('jed')),
        },
        providers: [{ provide: Router, useValue: { navigateByUrl } }],
      });
      expect(buttonIn(el.querySelector('app-page-header')!, OPEN)).toBeDefined();
      expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/not-found', {
        skipLocationChange: true,
      });
    });

    it('is not offered to the Organization Administrator, who sees the overdue mark all the same', async () => {
      const { el } = await inboxOf(supervises(), {
        branchInbox: () => of(pageOf({ ...item, isOverdue: true })),
      });
      expect(el.querySelector('tbody')!.textContent).toContain('conversations.inbox.overdue');
      expect(buttonIn(el, OPEN)).toBeUndefined();
    });

    it('reads the inbox again once it is saved, and not when it is cancelled', async () => {
      const branchInbox = vi
        .fn()
        .mockReturnValueOnce(of(pageOf({ ...item, isOverdue: true })))
        .mockReturnValue(of(pageOf({ ...item, isOverdue: false })));
      const { el, press, settle } = await inboxOf(supervises('ruh'), {
        branchInbox,
        responseTime: () => of({ workingDays: 2, version: 0 }),
        setResponseTime: () => of({ workingDays: 5, version: 1 }),
      });
      const dialog = () => document.querySelector<HTMLElement>('app-response-time-dialog');
      const closed = () =>
        vi.waitFor(async () => {
          await settle();
          expect(dialog()).toBeNull();
        });
      await press(OPEN);
      await press('common.cancel', dialog()!);
      await closed();
      expect(branchInbox).toHaveBeenCalledTimes(1);

      await press(OPEN);
      dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await closed();
      expect(branchInbox).toHaveBeenCalledTimes(2);
      expect(el.textContent).not.toContain('conversations.inbox.overdue');
    });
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
