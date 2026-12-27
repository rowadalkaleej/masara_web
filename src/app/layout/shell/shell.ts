import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';

/** Below this width the sidebar becomes a drawer opened from the top bar's menu button. */
export const NARROW_SHELL_QUERY = '(max-width: 1023.98px)';

/**
 * Authenticated application frame, as in the prototype: navy sidebar, white top bar, routed content on
 * the grey page background. On narrow screens the sidebar is a drawer over the content: the menu button
 * opens it, and a click outside, Escape or a navigation closes it.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Header, Sidebar],
  host: { '(keydown.escape)': 'closeNav(true)' },
  template: `
    <div class="shell" [class.narrow]="narrow()">
      <app-sidebar
        id="main-nav"
        class="shell-sidebar"
        [class.open]="navOpen()"
        [attr.inert]="narrow() && !navOpen() ? '' : null"
      />
      @if (narrow() && navOpen()) {
        <div class="backdrop" aria-hidden="true" (click)="closeNav(false)"></div>
      }
      <div class="shell-main">
        <app-header [showMenuButton]="narrow()" [menuOpen]="navOpen()" (menuToggle)="toggleNav()" />
        <main class="shell-content" id="main-content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: `
    .shell {
      display: flex;
      min-block-size: 100vh;
    }
    .shell-sidebar {
      flex: 0 0 256px;
    }
    .shell-main {
      flex: 1 1 0;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
    }
    /* One page padding (design rules §2), shared as variables so the title bar and the module menu can sit
       flush against the top bar and the page edges. */
    .shell-content {
      --page-pad-block-start: 24px;
      --page-pad-block-end: 32px;
      --page-pad-inline: 24px;
      padding-block: var(--page-pad-block-start) var(--page-pad-block-end);
      padding-inline: var(--page-pad-inline);
      inline-size: 100%;
    }
    .narrow .shell-sidebar {
      position: fixed;
      inset-block: 0;
      inset-inline-start: 0;
      z-index: 1001;
      inline-size: min(280px, 85vw);
      overflow-y: auto;
      translate: -100% 0;
      visibility: hidden;
      /* Hidden only once it has slid out; shown at once on open, so focus can move into it. */
      transition:
        translate 200ms ease,
        visibility 0s 200ms;
    }
    :host-context([dir='rtl']) .narrow .shell-sidebar {
      translate: 100% 0;
    }
    .narrow .shell-sidebar.open,
    :host-context([dir='rtl']) .narrow .shell-sidebar.open {
      translate: 0 0;
      visibility: visible;
      transition: translate 200ms ease;
      box-shadow: var(--shadow-card);
    }
    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgb(0 0 0 / 32%);
    }
    @media (max-width: 560px) {
      .shell-content {
        --page-pad-block-start: 16px;
        --page-pad-inline: 12px;
      }
    }
    /* On paper there is only the page itself. */
    @media print {
      :host {
        display: block;
      }
      .shell,
      .shell-main {
        display: block;
        min-block-size: 0;
      }
      .shell .shell-sidebar,
      .backdrop,
      app-header {
        display: none;
      }
      .shell .shell-content {
        padding: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .narrow .shell-sidebar {
        transition: none;
      }
    }
  `,
})
export class Shell {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly narrow = toSignal(
    inject(BreakpointObserver)
      .observe(NARROW_SHELL_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly navOpen = signal(false);

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.navOpen.set(false));
  }

  protected toggleNav(): void {
    if (this.navOpen()) {
      this.closeNav(true);
      return;
    }
    this.navOpen.set(true);
    // Keyboard users land in the drawer they just opened.
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('#main-nav a, #main-nav button')?.focus(),
      { injector: this.injector },
    );
  }

  /** Closes the drawer; `returnFocus` puts focus back on the menu button (Escape, second press). */
  protected closeNav(returnFocus: boolean): void {
    if (!this.narrow() || !this.navOpen()) {
      return;
    }
    this.navOpen.set(false);
    if (returnFocus) {
      this.document.getElementById('nav-toggle')?.focus();
    }
  }
}
