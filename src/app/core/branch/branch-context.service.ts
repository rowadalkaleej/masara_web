import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { silentErrors } from '../http/http-context';

/** A role's name in both languages, as `me/branches` and the access screens show it. */
export interface RoleName {
  id: string;
  nameAr: string;
  nameEn: string;
  systemKey: string | null;
}

/** A branch the signed-in user may work in, with the roles they hold there (`GET me/branches`). */
export interface MyBranch {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  roles: RoleName[];
}

/** The system role every guardian with an account holds, in every branch. */
export const PARENT_ROLE_KEY = 'parent';

const STORAGE_PREFIX = 'masara.branch.';

/**
 * The branch the user is working in, sent to the API as `X-Branch-Id`. `load()` reads the user's branches
 * and restores their last choice from `localStorage` when it is still one of them (a stale or tampered value
 * is ignored); otherwise the first active branch is chosen. A user who works organization-wide and holds no
 * branch role has no active branch.
 */
@Injectable({ providedIn: 'root' })
export class BranchContextService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private readonly list = signal<readonly MyBranch[]>([]);
  private readonly active = signal<string | null>(null);
  private userId: string | null = null;

  readonly branches = this.list.asReadonly();
  readonly activeBranchId = this.active.asReadonly();
  readonly activeBranch = computed(() => this.list().find((b) => b.id === this.active()) ?? null);

  async load(userId: string): Promise<void> {
    this.userId = userId;
    const branches = await firstValueFrom(
      this.http.get<MyBranch[]>(`${this.config.apiBaseUrl}/v1/identity/me/branches`, {
        context: silentErrors(),
      }),
    );
    this.list.set(branches);
    const stored = read(STORAGE_PREFIX + userId);
    const choice =
      branches.find((b) => b.id === stored) ?? branches.find((b) => b.isActive) ?? branches[0];
    this.active.set(choice?.id ?? null);
  }

  /** Makes `branchId` active and remembers it for this user. Unknown ids are ignored. */
  select(branchId: string): boolean {
    if (!this.list().some((b) => b.id === branchId)) {
      return false;
    }
    this.active.set(branchId);
    if (this.userId) {
      write(STORAGE_PREFIX + this.userId, branchId);
    }
    return true;
  }

  clear(): void {
    this.userId = null;
    this.list.set([]);
    this.active.set(null);
  }

  /** Kept for callers that set the branch directly (tests, deep links). */
  setActiveBranch(branchId: string | null): void {
    this.active.set(branchId);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode): the choice simply is not remembered.
  }
}
