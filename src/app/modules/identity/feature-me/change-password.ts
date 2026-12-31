import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, NotificationService } from '@core';
import { FormField, PageHeader, WaitsDirective } from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { PasswordRules, passwordErrorKey } from '../ui/password-rules';

/**
 * Change my password. Forced after signing in with a temporary password: nothing else opens until it is done.
 * This session continues; every other one ends.
 */
@Component({
  selector: 'app-change-password',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    PasswordRules,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <app-page-header [title]="'identity.password.changeTitle' | transloco" />
    <form class="card narrow" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      @if (auth.user()?.mustChangePassword) {
        <div class="alert alert-warning" role="status">
          {{ 'identity.password.mustChange' | transloco }}
        </div>
      }
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-form-field
        [label]="'identity.password.current' | transloco"
        for="currentPassword"
        [required]="true"
        [control]="form.controls.currentPassword"
      >
        <mat-form-field
          ><input
            matInput
            id="currentPassword"
            type="password"
            formControlName="currentPassword"
            autocomplete="current-password"
            dir="ltr"
        /></mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'identity.password.new' | transloco"
        for="newPassword"
        [required]="true"
        [control]="form.controls.newPassword"
      >
        <mat-form-field
          ><input
            matInput
            id="newPassword"
            type="password"
            formControlName="newPassword"
            autocomplete="new-password"
            dir="ltr"
        /></mat-form-field>
      </app-form-field>
      <app-password-rules [password]="password()" />
      <app-form-field
        [label]="'identity.password.confirm' | transloco"
        for="confirm"
        [required]="true"
        [control]="form.controls.confirm"
      >
        <mat-form-field
          ><input
            matInput
            id="confirm"
            type="password"
            formControlName="confirm"
            autocomplete="new-password"
            dir="ltr"
        /></mat-form-field>
      </app-form-field>
      <div class="form-actions">
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'identity.password.change' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .narrow {
      max-inline-size: 30rem;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ChangePassword {
  private readonly api = inject(IdentityApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  });
  protected readonly password = toSignal(this.form.controls.newPassword.valueChanges, {
    initialValue: '',
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    const { currentPassword, newPassword, confirm } = this.form.getRawValue();
    if (this.form.invalid) {
      return;
    }
    if (newPassword !== confirm) {
      this.error.set('identity.password.mismatch');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.changePassword(currentPassword, newPassword).subscribe({
      next: async () => {
        const user = this.auth.user();
        if (user) {
          this.auth.updateUser({ ...user, mustChangePassword: false });
          await this.auth.loadAccess();
        }
        this.notifications.success('identity.password.changed');
        await this.router.navigateByUrl('/');
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(passwordErrorKey(error.code));
      },
    });
  }
}
