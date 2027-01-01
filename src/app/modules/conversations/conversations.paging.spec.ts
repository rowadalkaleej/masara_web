import { Location } from '@angular/common';
import { Component, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter, withComponentInputBinding } from '@angular/router';
import { BranchContextService } from '@core';
import { of } from 'rxjs';
import { BranchInbox } from './feature-branch-inbox/branch-inbox';
import { MyConversations } from './feature-my-conversations/my-conversations';
import { item, pageOf, render, riyadh } from './testing';
import { expectFocusNotNowOn } from '@shared/testing';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Shell {}

@Component({ template: '' })
class Other {}

describe('paging of the conversation lists', () => {
  async function open(url: string) {
    const load = vi.fn<(...args: unknown[]) => unknown>(() =>
      of({ ...pageOf(item), totalCount: 100 }),
    );
    // Before `render`, which adds its own providers to these.
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: '', pathMatch: 'full', component: Other },
            { path: 'conversations', pathMatch: 'full', component: MyConversations },
            { path: 'conversations/inbox', component: BranchInbox },
            { path: 'conversations/:id', component: Other },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    const { el, settle } = await render(Shell, { api: { mine: load, branchInbox: load } });
    const router = TestBed.inject(Router);
    router.initialNavigation();
    await settle();
    const go = async (to: string, skipLocationChange = false) => {
      await router.navigateByUrl(to, { skipLocationChange });
      await settle();
    };
    await go(url);
    return {
      load,
      router,
      go,
      back: async (to: string) => {
        TestBed.inject(Location).back();
        await vi.waitFor(() => expect(router.url).toBe(to));
        await settle();
      },
      button: (selector: string) => el.querySelector<HTMLButtonElement>(selector)!,
      press: async (selector: string) => {
        el.querySelector<HTMLButtonElement>(selector)!.click();
        await settle();
      },
      /** As the branch switcher does: the page is opened again at the same address. */
      switchBranch: async () => {
        const context = TestBed.inject(BranchContextService);
        (context.activeBranch as WritableSignal<unknown>).set({ ...riyadh, id: 'jed' });
        const current = router.url;
        await go('/', true);
        await go(current);
      },
    };
  }

  const nextInbox = '.mat-mdc-paginator-navigation-next';

  it('returns to the same page of my conversations on Back', async () => {
    const { load, press, go, back, button } = await open('/conversations');
    expect(load).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 });
    button('nav button:first-of-type').focus();
    expectFocusNotNowOn('conversations.list.previous', 'conversations.list.isFirst');
    await press('nav button:last-of-type');
    expect(load).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });

    await go('/conversations/c1');
    load.mockClear();
    await back('/conversations?page=2');
    expect(load).toHaveBeenCalledExactlyOnceWith({ page: 2, pageSize: 20 });

    await press('nav button:first-of-type');
    expect(load).toHaveBeenLastCalledWith({ page: 1, pageSize: 20 });
  });

  it('keeps the focus on "Next" on the last page of my conversations, and says that it is the last', async () => {
    const { load, press, button } = await open('/conversations?page=4');
    button('nav button:last-of-type').focus();
    await press('nav button:last-of-type');
    expect(load).toHaveBeenLastCalledWith({ page: 5, pageSize: 20 });
    expectFocusNotNowOn('conversations.list.next', 'conversations.list.isLast');
    await press('nav button:last-of-type');
    expect(load).toHaveBeenLastCalledWith({ page: 5, pageSize: 20 });
  });

  it('returns to the same page of the branch inbox on Back', async () => {
    const { load, press, go, back, router } = await open('/conversations/inbox?pageSize=10');
    await press(nextInbox);
    expect(load).toHaveBeenLastCalledWith('ruh', { page: 2, pageSize: 10 });
    const address = router.url;

    await go('/conversations/c1');
    load.mockClear();
    await back(address);
    expect(load).toHaveBeenCalledExactlyOnceWith('ruh', { page: 2, pageSize: 10 });
  });

  it('opens the inbox of another branch on page 1, and pages through it from there', async () => {
    const { load, press, switchBranch } = await open('/conversations/inbox');
    await press(nextInbox);
    await press(nextInbox);
    expect(load).toHaveBeenLastCalledWith('ruh', { page: 3, pageSize: 20 });

    load.mockClear();
    await switchBranch();
    expect(load).toHaveBeenCalledExactlyOnceWith('jed', { page: 1, pageSize: 20 });

    await press(nextInbox);
    expect(load).toHaveBeenLastCalledWith('jed', { page: 2, pageSize: 20 });
  });

  it('opens page 1 on Back when the branch was switched on the conversation', async () => {
    const { load, press, go, back, router, switchBranch } = await open('/conversations/inbox');
    await press(nextInbox);
    const address = router.url;
    await go('/conversations/c1');
    await switchBranch();

    load.mockClear();
    await back(address);
    expect(load).toHaveBeenCalledExactlyOnceWith('jed', { page: 1, pageSize: 20 });
  });

  it.each(['0', '-2', 'x'])('opens page 1 for the page "%s"', async (page) => {
    const { load } = await open(`/conversations?page=${page}`);
    expect(load).toHaveBeenCalledExactlyOnceWith({ page: 1, pageSize: 20 });
  });
});
