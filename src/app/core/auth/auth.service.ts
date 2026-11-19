import { Injectable, computed, signal } from '@angular/core';

export interface AuthSession {
  accessToken: string;
  permissions: readonly string[];
}

/**
 * Holds the signed-in session. Sign-in, refresh and sign-out will call the
 * Identity API once it exists; for now this is only the client-side state.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly session = signal<AuthSession | null>(null);

  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly permissions = computed(() => new Set(this.session()?.permissions ?? []));

  setSession(session: AuthSession | null): void {
    this.session.set(session);
  }

  hasPermission(permission: string | readonly string[]): boolean {
    const required = typeof permission === 'string' ? [permission] : permission;
    const granted = this.permissions();
    return required.every((p) => granted.has(p));
  }
}
