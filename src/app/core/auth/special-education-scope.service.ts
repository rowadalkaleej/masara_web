import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanMatchFn, Router, UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { silentErrors } from '../http/http-context';
import { UNAVAILABLE_PATH } from '../navigation/open-again';
import { AuthService } from './auth.service';
import { FORBIDDEN_PATH } from './permission.guard';

/** A branch the signed-in user supervises. */
export interface SupervisorBranch {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/** What the user supervises in special education (`GET me/special-education-scope`). */
export interface SpecialEducationScope {
  isHeadSupervisor: boolean;
  supervisorBranches: SupervisorBranch[];
}

const NONE: SpecialEducationScope = { isHeadSupervisor: false, supervisorBranches: [] };

/** A Supervisor is the Head Supervisor or someone who supervises at least one branch. */
export function isSupervisorScope(scope: SpecialEducationScope): boolean {
  return scope.isHeadSupervisor || scope.supervisorBranches.length > 0;
}

/** Of one branch: the Head Supervisor is a Supervisor of every one. */
export function supervisesBranch(scope: SpecialEducationScope, branchId: string | null): boolean {
  return scope.isHeadSupervisor || scope.supervisorBranches.some((b) => b.id === branchId);
}

/**
 * Whether the signed-in user is a special education Supervisor, and of which branches. Being a Supervisor is an
 * appointment, not a permission, so it is asked from its own endpoint. The sidebar keeps it fresh; `ensure()` is
 * for guards, which must wait for the first answer. An answer never outlives the user it was given for. A failed
 * request is no answer: it rejects, is not remembered, and the next call asks again.
 */
@Injectable({ providedIn: 'root' })
export class SpecialEducationScopeService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(APP_CONFIG).apiBaseUrl}/v1/identity/me/special-education-scope`;

  private readonly answer = signal<{ userId: string; scope: SpecialEducationScope } | null>(null);
  private running: { userId: string; result: Promise<SpecialEducationScope> } | null = null;

  readonly scope = computed(() => {
    const answer = this.answer();
    return answer && answer.userId === this.auth.user()?.id ? answer.scope : NONE;
  });
  readonly isSupervisor = computed(() => isSupervisorScope(this.scope()));

  /** The scope, from the last answer when there is one. Rejects when it cannot be known. */
  ensure(): Promise<SpecialEducationScope> {
    const answer = this.answer();
    return answer && answer.userId === this.auth.user()?.id
      ? Promise.resolve(answer.scope)
      : this.refresh();
  }

  /** Asks again. Callers at the same time share one request; a failure rejects and keeps the last answer. */
  refresh(): Promise<SpecialEducationScope> {
    const user = this.auth.user();
    if (!user || user.mustChangePassword) return Promise.resolve(NONE);
    if (this.running?.userId === user.id) return this.running.result;
    const running = { userId: user.id, result: this.load(user.id) };
    this.running = running;
    const done = () => {
      if (this.running === running) this.running = null;
    };
    running.result.then(done, done);
    return running.result;
  }

  private async load(userId: string): Promise<SpecialEducationScope> {
    const scope = await firstValueFrom(
      this.http.get<SpecialEducationScope>(this.url, { context: silentErrors() }),
    );
    if (this.auth.user()?.id === userId) this.answer.set({ userId, scope });
    return scope;
  }
}

/**
 * For routes that depend on being a Supervisor: `decide` gets the answer. When there is none, the user goes to the
 * "could not be opened" page, which can try the same address again. Call it in an injection context.
 */
export async function whenSupervisorKnown<T>(
  decide: (isSupervisor: boolean) => T,
): Promise<T | UrlTree> {
  const router = inject(Router);
  const returnUrl = router.currentNavigation()?.extractedUrl.toString() ?? router.url;
  let scope: SpecialEducationScope;
  try {
    scope = await inject(SpecialEducationScopeService).ensure();
  } catch {
    return router.createUrlTree([UNAVAILABLE_PATH], { queryParams: { returnUrl } });
  }
  return decide(isSupervisorScope(scope));
}

/** Route guard for pages of special education Supervisors; others land on the forbidden page. */
export const supervisorGuard: CanMatchFn = () => {
  const router = inject(Router);
  return whenSupervisorKnown((yes) => yes || router.parseUrl(FORBIDDEN_PATH));
};
