import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
// Not from '@layout' and '@shared': the barrels would put the shell and every shared widget into the initial bundle.
import { focusNewPage } from './layout/page-focus/page-focus';
import { focusPressed } from './layout/page-focus/pressed-focus';
import { IdleWarning } from './shared/ui/idle-warning/idle-warning';
import { ToastHost } from './shared/ui/toast-host/toast-host';

/** Root: the routed page plus the toast host, so toasts show on the sign-in page as well as in the shell. The idle
 * warning is loaded once the page is there, long before it can be needed. The focus goes to what is
 * pressed, and follows the page that opens. */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastHost, IdleWarning],
  template: `
    <router-outlet />
    <app-toast-host />
    @defer {
      <app-idle-warning />
    }
  `,
})
export class App {
  constructor() {
    focusPressed();
    focusNewPage();
  }
}
