import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError } from '@core';
import { FormField, WaitsDirective } from '@shared';
import { IdentityApi } from '../data-access/identity.api';

/**
 * Forgot password: asks for the email and always shows the same confirmation, whether or not the address has
 * an account, so the page never tells who is registered.
 */
@Component({
  selector: 'app-forgot-password',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h1 class="title" tabindex="-1">{{ 'identity.forgot.title' | transloco }}</h1>
    @if (sent()) {
      <div class="alert alert-success" role="status">{{ 'identity.forgot.sent' | transloco }}</div>
      <a matButton routerLink="../sign-in">{{ 'identity.forgot.backToSignIn' | transloco }}</a>
    } @else {
      <p class="subtitle">{{ 'identity.forgot.subtitle' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <app-form-field
          [label]="'identity.signIn.email' | transloco"
          for="email"
          [required]="true"
          [control]="form.controls.email"
        >
          <mat-form-field
            ><input
              matInput
              id="email"
              type="email"
              formControlName="email"
              autocomplete="username"
              dir="ltr"
          /></mat-form-field>
        </app-form-field>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'identity.forgot.submit' | transloco }}
        </button>
        <a matButton routerLink="../sign-in">{{ 'identity.forgot.backToSignIn' | transloco }}</a>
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
export class ForgotPassword {
  private readonly api = inject(IdentityApi);
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.forgotPassword(this.form.getRawValue().email.trim()).subscribe({
      next: () => this.sent.set(true),
      error: (error: ApiError) => {
        this.busy.set(false);
        // Only "too many requests" is worth saying; anything else would hint at the account.
        this.error.set(error.status === 429 ? 'identity.forgot.tooMany' : 'errors.unavailable');
      },
    });
  }
}
