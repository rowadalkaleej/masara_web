import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '@core';
import { EmptyState, WaitsDirective } from '@shared';

/**
 * Shown to a signed-in user who has no branch to work in, typically because their only branch was
 * deactivated (decision D4). Access comes back on its own when the branch is reactivated or another one is
 * assigned; "Check again" reloads it.
 */
@Component({
  selector: 'app-no-branch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, RouterLink, MatButton, EmptyState, WaitsDirective],
  template: `
    <div class="card">
      <app-empty-state
        [title]="'noBranch.title' | transloco"
        [message]="'noBranch.message' | transloco"
      />
      <div class="form-actions">
        <a matButton routerLink="/me">{{ 'layout.myProfile' | transloco }}</a>
        <button matButton type="button" (click)="auth.signOut()">
          {{ 'layout.signOut' | transloco }}
        </button>
        <button matButton="filled" type="button" [appWaits]="checking()" (click)="checkAgain()">
          {{ 'noBranch.checkAgain' | transloco }}
        </button>
      </div>
    </div>
  `,
})
export class NoBranch {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly checking = signal(false);

  protected async checkAgain(): Promise<void> {
    this.checking.set(true);
    await this.auth.loadAccess();
    this.checking.set(false);
    await this.router.navigateByUrl('/');
  }
}
