import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
// Not from '@shared': the barrel would put every shared widget into the initial bundle.
import { IdleWarning } from './shared/ui/idle-warning/idle-warning';
import { ToastHost } from './shared/ui/toast-host/toast-host';

/** Root: the routed page plus the toast host, so toasts show on the sign-in page as well as in the shell. The idle
 * warning is loaded once the page is there, long before it can be needed. */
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
export class App {}
