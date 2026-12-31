import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError } from '@core';
import { FormField, WaitsDirective } from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { PasswordRules, passwordErrorKey } from '../ui/password-rules';

/**
 * Set a password from an emailed link: an invitation (`purpose=invite`) or a reset. The token is used once;
 * afterwards the user signs in with the new password.
 */
@Component({
  selector: 'app-reset-password',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    FormField,
    PasswordRules,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h1 class="title" tabindex="-1">
      {{
        (purpose() === 'invite' ? 'identity.reset.inviteTitle' : 'identity.reset.title') | transloco
      }}
    </h1>
    @if (done()) {
      <div class="alert alert-success" role="status">{{ 'identity.reset.done' | transloco }}</div>
      <a matButton="filled" routerLink="../sign-in">{{ 'identity.signIn.submit' | transloco }}</a>
    } @else if (!token()) {
      <div class="alert alert-danger" role="alert">
        {{ 'identity.errors.auth.reset_token_invalid' | transloco }}
      </div>
      <a matButton routerLink="../forgot-password">{{ 'identity.reset.askAgain' | transloco }}</a>
    } @else {
      <p class="subtitle">{{ 'identity.reset.subtitle' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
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
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'identity.reset.submit' | transloco }}
        </button>
      </form>
    }
  `,
  styles: `
    .title {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .subtitle {
      margin-block: 4px 24px;
      color: var(--color-text-muted);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ResetPassword {
  private readonly api = inject(IdentityApi);

  /** From the emailed link. */
  readonly token = input<string>();
  readonly purpose = input<string>();

  protected readonly done = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  });
  protected readonly password = toSignal(this.form.controls.newPassword.valueChanges, {
    initialValue: '',
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    const { newPassword, confirm } = this.form.getRawValue();
    if (this.form.invalid) {
      return;
    }
    if (newPassword !== confirm) {
      this.error.set('identity.password.mismatch');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.resetPassword(this.token() ?? '', newPassword).subscribe({
      next: () => this.done.set(true),
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(passwordErrorKey(error.code));
      },
    });
  }
}
