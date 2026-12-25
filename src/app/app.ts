import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
// Not from '@shared': the barrel would put every shared widget into the initial bundle.
import { ToastHost } from './shared/ui/toast-host/toast-host';

/** Root: the routed page plus the toast host, so toasts show on the sign-in page as well as in the shell. */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastHost],
  template: '<router-outlet /><app-toast-host />',
})
export class App {}
