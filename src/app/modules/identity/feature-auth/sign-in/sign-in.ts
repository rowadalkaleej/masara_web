import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, safeReturnUrl } from '@core';
import { FormField } from '@shared';
import { SignInMessage, signInError } from './sign-in-error';

/** Email and password sign-in (BR-IAM-002). Returns to `returnUrl` (same-app paths only) afterwards. */
@Component({
  selector: 'app-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    FormField,
    MatFormField,
    MatInput,
    MatSuffix,
    MatButton,
    MatIconButton,
    MatIcon,
    MatProgressSpinner,
  ],
  template: `
    <h1 class="title">{{ 'identity.signIn.title' | transloco }}</h1>
    <p class="subtitle">{{ 'identity.signIn.subtitle' | transloco }}</p>

    @if (message(); as m) {
      <div class="alert" role="alert">
        <mat-icon svgIcon="error" />
        <span>{{ m.key | transloco: m.params }}</span>
      </div>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <app-form-field
        [label]="'identity.signIn.email' | transloco"
        for="email"
        [required]="true"
        [control]="form.controls.email"
      >
        <mat-form-field>
          <input
            matInput
            id="email"
            type="email"
            formControlName="email"
            autocomplete="username"
            dir="ltr"
          />
        </mat-form-field>
      </app-form-field>

      <app-form-field
        [label]="'identity.signIn.password' | transloco"
        for="password"
        [required]="true"
        [control]="form.controls.password"
      >
        <mat-form-field>
          <input
            matInput
            id="password"
            [type]="showPassword() ? 'text' : 'password'"
            formControlName="password"
            autocomplete="current-password"
            dir="ltr"
          />
          <button
            matIconButton
            matSuffix
            type="button"
            (click)="showPassword.set(!showPassword())"
            [attr.aria-label]="
              (showPassword() ? 'identity.signIn.hidePassword' : 'identity.signIn.showPassword')
                | transloco
            "
            [attr.aria-pressed]="showPassword()"
          >
            <mat-icon [svgIcon]="showPassword() ? 'visibility_off' : 'visibility'" />
          </button>
        </mat-form-field>
      </app-form-field>

      <button matButton="filled" class="submit" type="submit" [disabled]="submitting()">
        @if (submitting()) {
          <mat-progress-spinner mode="indeterminate" diameter="18" />
        }
        {{ 'identity.signIn.submit' | transloco }}
      </button>
      <a class="forgot" routerLink="../forgot-password">{{
        'identity.signIn.forgot' | transloco
      }}</a>
    </form>
  `,
  styles: `
    .title {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .subtitle {
      margin-block: 4px 20px;
      color: var(--color-text-muted);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .alert {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-block-end: 16px;
      padding: 10px 12px;
      border-radius: var(--radius-sm);
      background: var(--color-danger-soft);
      color: var(--color-danger);
      font-weight: 500;
    }
    .alert mat-icon {
      flex: none;
      inline-size: 20px;
      block-size: 20px;
    }
    .forgot {
      align-self: center;
      font-size: 13px;
    }
    .submit {
      margin-block-start: 4px;
      inline-size: 100%;
    }
    .submit mat-progress-spinner {
      --mat-progress-spinner-active-indicator-color: currentColor;
      margin-inline-end: 8px;
    }
  `,
})
export class SignIn {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** From the query string (`?returnUrl=`), via router input binding. */
  readonly returnUrl = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly message = signal<SignInMessage | null>(null);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.signIn(email, password).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (error: ApiError) => {
        this.submitting.set(false);
        this.message.set(signInError(error));
        this.form.controls.password.reset();
      },
    });
  }
}
