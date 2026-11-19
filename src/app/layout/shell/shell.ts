import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';

/** Authenticated application frame: header, side navigation and the routed module content. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Header, Sidebar],
  template: `
    <div class="shell">
      <app-header class="shell-header" />
      <app-sidebar class="shell-sidebar" />
      <main class="shell-content">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .shell {
      display: grid;
      grid-template-columns: auto 1fr;
      grid-template-rows: auto 1fr;
      grid-template-areas:
        'header header'
        'sidebar content';
      min-block-size: 100vh;
    }
    .shell-header {
      grid-area: header;
    }
    .shell-sidebar {
      grid-area: sidebar;
    }
    .shell-content {
      grid-area: content;
      padding: 1.5rem;
    }
  `,
})
export class Shell {}
