import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { safeReturnUrl } from '@core';
import { EmptyState, WaitsDirective } from '@shared';

/**
 * Shown when the service did not answer, so it is not known whether the user may open a page. "Try again" opens the
 * same address (`?returnUrl=`) once more.
 */
@Component({
  selector: 'app-unavailable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, RouterLink, MatButton, EmptyState, WaitsDirective],
  template: `
    <div class="card">
      <app-empty-state
        [title]="'unavailable.title' | transloco"
        [message]="'errors.unavailable' | transloco"
      />
      <div class="form-actions">
        <a matButton routerLink="/">{{ 'notFound.backHome' | transloco }}</a>
        <button matButton="filled" type="button" [appWaits]="trying()" (click)="tryAgain()">
          {{ 'unavailable.tryAgain' | transloco }}
        </button>
      </div>
    </div>
  `,
})
export class Unavailable {
  private readonly router = inject(Router);
  /** From the query string. */
  readonly returnUrl = input<string>();
  protected readonly trying = signal(false);

  protected async tryAgain(): Promise<void> {
    this.trying.set(true);
    await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    this.trying.set(false);
  }
}
