import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Portal } from '../auth/portal';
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

/** The system role every guardian with an account holds. */
const PARENT_ROLE_KEY = 'parent';

/**
 * Whether these are the branches of someone who is only a guardian: Parent is their one role in each. Their list has
 * the active branches of their children, and they do not choose among them.
 */
export function isOnlyGuardian(branches: readonly MyBranch[]): boolean {
  return (
    branches.length > 0 &&
    branches.every((b) => b.roles.length && b.roles.every((r) => r.systemKey === PARENT_ROLE_KEY))
  );
}

/** The user's branches in one portal and the one to work in, not in use yet. */
export interface LoadedBranches {
  userId: string;
  branches: readonly MyBranch[];
  activeBranchId: string | null;
}

const STORAGE_PREFIX = 'masara.branch.';

/**
 * The system roles whose holders can be on a student's care team, and so be given a diagnosis section. No permission
 * says it.
 */
export const CARE_TEAM_ROLES = ['teacher', 'specialist'];

/**
 * The branch the user is working in, sent to the API as `X-Branch-Id`. `load()` reads the user's branches
 * and restores their last choice from `localStorage` when it is still one of them (a stale or tampered value
 * is ignored); otherwise the first active branch is chosen. A user who works organization-wide and holds no
 * branch role has no active branch.
 *
 * Someone who is only a guardian works in the branch of their children when it is one, and in none when there are
 * several or none: the organization's settings apply then. They have no switcher, so a stored choice is ignored.
 *
 * The list is that of one portal. The Guardian portal lists the Parent role only, so the rule above applies there and
 * the branch remembered for the Staff portal is left alone.
 */
@Injectable({ providedIn: 'root' })
export class BranchContextService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private readonly list = signal<readonly MyBranch[]>([]);
  private readonly active = signal<string | null>(null);
  private userId: string | null = null;
  /** Goes up when the list is replaced or cleared: a load that was still waiting must not undo that. */
  private version = 0;

  readonly branches = this.list.asReadonly();
  readonly activeBranchId = this.active.asReadonly();
  readonly activeBranch = computed(() => this.list().find((b) => b.id === this.active()) ?? null);

  /** Whether the user holds one of these system roles in any of their branches. */
  holdsRole(systemKeys: readonly string[]): boolean {
    return this.list().some((b) =>
      b.roles.some(({ systemKey }) => !!systemKey && systemKeys.includes(systemKey)),
    );
  }

  /** Loads the user's branches in `portal` and works in them, unless others took their place meanwhile. */
  async load(userId: string, portal: Portal): Promise<void> {
    const version = this.version;
    const loaded = await this.fetch(userId, portal);
    if (version === this.version) {
      this.replace(loaded);
    }
  }

  /** The user's branches in `portal`, without changing the current ones. */
  async fetch(
    userId: string,
    portal: Portal,
    context: HttpContext = silentErrors(),
  ): Promise<LoadedBranches> {
    const branches = await firstValueFrom(
      this.http.get<MyBranch[]>(`${this.config.apiBaseUrl}/v1/identity/me/branches`, {
        params: { portal },
        context,
      }),
    );
    return { userId, branches, activeBranchId: this.choose(branches, userId)?.id ?? null };
  }

  /** Works in these branches instead of the current ones. */
  replace({ userId, branches, activeBranchId }: LoadedBranches): void {
    this.version++;
    this.userId = userId;
    this.list.set(branches);
    this.active.set(activeBranchId);
  }

  private choose(branches: readonly MyBranch[], userId: string): MyBranch | undefined {
    if (isOnlyGuardian(branches)) {
      return branches.length === 1 ? branches[0] : undefined;
    }
    const stored = read(STORAGE_PREFIX + userId);
    return branches.find((b) => b.id === stored) ?? branches.find((b) => b.isActive) ?? branches[0];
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
    this.version++;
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
