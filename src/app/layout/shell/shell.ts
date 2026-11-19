import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmHost, ToastHost } from '@shared';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';

/**
 * Authenticated application frame, as in the prototype: navy sidebar, white top bar, routed content on
 * the grey page background. The sidebar wraps above the content on narrow screens.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Header, Sidebar, ToastHost, ConfirmHost],
  template: `
    <div class="shell">
      <app-sidebar class="shell-sidebar" />
      <div class="shell-main">
        <app-header />
        <main class="shell-content" id="main-content">
          <router-outlet />
        </main>
      </div>
    </div>
    <app-toast-host />
    <app-confirm-host />
  `,
  styles: `
    .shell {
      display: flex;
      flex-wrap: wrap;
      min-block-size: 100vh;
    }
    .shell-sidebar {
      flex: 1 1 236px;
      max-inline-size: 260px;
    }
    .shell-main {
      flex: 999 1 560px;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
    }
    .shell-content {
      padding-block: 18px;
      padding-inline: 20px;
      inline-size: 100%;
      max-inline-size: 1600px;
    }
    /* Narrow screens: the sidebar wraps above the content and keeps its natural height. */
    @media (max-width: 820px) {
      .shell {
        align-content: flex-start;
      }
      .shell-sidebar {
        max-inline-size: none;
      }
    }
  `,
})
export class Shell {}
