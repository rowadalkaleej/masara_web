import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, safeReturnUrl } from '@core';
import { FormField, WaitsDirective, Sentence } from '@shared';
import { PAUSED, SignInMessage, signInError } from './sign-in-error';

/**
 * Sign-in (BR-IAM-002): staff with email and password; parents with their phone and either a password or a
 * one-time code sent by SMS (students plan F2, G5). Returns to `returnUrl` (same-app paths only) afterwards. */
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
    MatButtonToggleGroup,
    MatButtonToggle,
    WaitsDirective,
    Sentence,
  ],
  template: `
    <h1 class="title" tabindex="-1">{{ 'identity.signIn.title' | transloco }}</h1>
    <p class="subtitle">
      {{
        (method() === 'email' ? 'identity.signIn.subtitle' : 'identity.signIn.subtitlePhone')
          | transloco
      }}
    </p>

    <div role="alert">
      @if (message(); as m) {
        <div class="alert">
          <mat-icon svgIcon="error" />
          <span><app-sentence [key]="m.key" [params]="m.params" /></span>
        </div>
      }
    </div>

    <mat-button-toggle-group
      class="method"
      hideSingleSelectionIndicator
      [value]="method()"
      (change)="setMethod($event.value)"
      [attr.aria-label]="'identity.signIn.method' | transloco"
    >
      <mat-button-toggle value="email">{{
        'identity.signIn.byEmail' | transloco
      }}</mat-button-toggle>
      <mat-button-toggle value="phone">{{
        'identity.signIn.byPhone' | transloco
      }}</mat-button-toggle>
    </mat-button-toggle-group>

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      @if (method() === 'email') {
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
      } @else {
        <app-form-field
          [label]="'identity.signIn.phone' | transloco"
          for="phone"
          [required]="true"
          [hint]="'identity.signIn.phoneHint' | transloco"
          [control]="form.controls.phone"
        >
          <mat-form-field>
            <input
              matInput
              id="phone"
              type="tel"
              formControlName="phone"
              autocomplete="username"
              dir="ltr"
            />
          </mat-form-field>
        </app-form-field>
      }

      @if (useCode()) {
        @if (codeSent()) {
          <p class="sent" role="status">{{ 'identity.signIn.codeSent' | transloco }}</p>
          <app-form-field
            [label]="'identity.signIn.code' | transloco"
            for="code"
            [required]="true"
            [control]="form.controls.code"
          >
            <mat-form-field>
              <input
                matInput
                id="code"
                formControlName="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                dir="ltr"
              />
            </mat-form-field>
          </app-form-field>
        }
      } @else {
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
      }

      <button matButton="filled" class="submit" type="submit" [appWaits]="submitting()">
        @if (submitting()) {
          <mat-progress-spinner mode="indeterminate" diameter="18" />
        }
        {{
          (useCode() && !codeSent() ? 'identity.signIn.sendCode' : 'identity.signIn.submit')
            | transloco
        }}
      </button>
      @if (method() === 'phone') {
        <button matButton type="button" class="switch" (click)="toggleCode()">
          {{ (useCode() ? 'identity.signIn.usePassword' : 'identity.signIn.useCode') | transloco }}
        </button>
      }
      <a class="forgot" routerLink="../forgot-password">{{
        'identity.signIn.forgot' | transloco
      }}</a>
    </form>
  `,
  styles: `
    .title {
      margin: 0;
      font-size: 28px;
      line-height: 36px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .subtitle {
      margin-block: 4px 24px;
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
    .method {
      inline-size: 100%;
      margin-block-end: 16px;
      border-color: var(--color-primary);
      --mat-button-toggle-height: 42px;
      --mat-button-toggle-selected-state-background-color: var(--color-primary);
      --mat-button-toggle-selected-state-text-color: #fff;
      --mat-button-toggle-text-color: var(--color-primary);
      --mat-button-toggle-divider-color: var(--color-primary);
      --mat-button-toggle-label-text-weight: 500;
    }
    .method mat-button-toggle {
      flex: 1;
    }
    .sent {
      margin: 0;
      color: var(--color-text-muted);
    }
    .switch {
      align-self: flex-start;
      padding-inline: 0;
    }
    .forgot {
      align-self: flex-start;
      font-size: 14px;
    }
    .submit {
      margin-block-start: 4px;
      inline-size: 100%;
      --mat-button-filled-container-height: 46px;
      font-size: 16px;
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
    phone: ['', [Validators.required, Validators.maxLength(32)]],
    password: ['', Validators.required],
    code: ['', Validators.required],
  });
  protected readonly method = signal<'email' | 'phone'>('email');
  protected readonly useCode = signal(false);
  protected readonly codeSent = signal(false);
  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly message = signal<SignInMessage | null>(
    this.auth.isAccessPaused() ? PAUSED : null,
  );

  protected setMethod(method: 'email' | 'phone'): void {
    this.method.set(method);
    this.useCode.set(false);
    this.codeSent.set(false);
    this.message.set(null);
  }

  protected toggleCode(): void {
    this.useCode.set(!this.useCode());
    this.codeSent.set(false);
    this.message.set(null);
  }

  protected submit(): void {
    const c = this.form.controls;
    const needed =
      this.method() === 'email'
        ? [c.email, c.password]
        : !this.useCode()
          ? [c.phone, c.password]
          : this.codeSent()
            ? [c.phone, c.code]
            : [c.phone];
    if (needed.some((control) => control.invalid)) {
      needed.forEach((control) => control.markAsTouched());
      return;
    }
    this.submitting.set(true);
    this.message.set(null);
    const { email, phone, password, code } = this.form.getRawValue();
    const fail = (error: ApiError) => {
      this.submitting.set(false);
      this.message.set(signInError(error));
      c.password.reset();
      c.code.reset();
    };

    if (this.method() === 'phone' && this.useCode() && !this.codeSent()) {
      this.auth.requestSignInCode(phone.trim()).subscribe({
        next: () => {
          this.submitting.set(false);
          this.codeSent.set(true);
        },
        error: fail,
      });
      return;
    }

    const signIn =
      this.method() === 'email'
        ? this.auth.signIn(email, password)
        : this.useCode()
          ? this.auth.signInWithCode(phone.trim(), code.trim())
          : this.auth.signInWithPhone(phone.trim(), password);
    signIn.subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: fail,
    });
  }
}
