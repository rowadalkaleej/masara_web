import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AUTH_ERROR } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';

/** The server's password policy as hints that tick as the user types; the server's answer still decides. */
export const PASSWORD_RULES = [
  { key: 'length', test: (p: string) => p.length >= 8 },
  { key: 'upper', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower', test: (p: string) => /[a-z]/.test(p) },
  { key: 'digit', test: (p: string) => /\d/.test(p) },
  { key: 'symbol', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

@Component({
  selector: 'app-password-rules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <ul class="rules" [attr.aria-label]="'identity.password.rulesTitle' | transloco">
      @for (rule of rules(); track rule.key) {
        <li [class.ok]="rule.ok">
          <span aria-hidden="true">{{ rule.ok ? '✓' : '•' }}</span>
          {{ 'identity.password.rules.' + rule.key | transloco }}
        </li>
      }
    </ul>
  `,
  styles: `
    .rules {
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 12px;
      color: var(--color-text-muted);
      display: grid;
      gap: 2px;
    }
    .ok {
      color: var(--color-success);
    }
  `,
})
export class PasswordRules {
  readonly password = input('');
  protected readonly rules = computed(() =>
    PASSWORD_RULES.map((r) => ({ key: r.key, ok: r.test(this.password()) })),
  );
}

/** Maps the server's failed rule codes (`auth.password_policy` → `rules`) to a message key. */
export function passwordErrorKey(code: string): string {
  switch (code) {
    case 'auth.password_policy':
      return 'identity.password.policyFailed';
    case AUTH_ERROR.guardianAccessPaused:
      return 'identity.signIn.errors.guardianAccessPaused';
    default:
      return `identity.errors.${code}`;
  }
}
