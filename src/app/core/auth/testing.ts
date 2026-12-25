import { HttpTestingController } from '@angular/common/http/testing';
import { MyBranch } from '../branch/branch-context.service';
import { AuthResponse } from './auth.models';
import { Portal } from './portal';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** What a sign-in or a refresh answers, for fifteen minutes. Test helper only. */
export function authResponse(accessToken: string, userId = 'u1'): AuthResponse {
  return {
    accessToken,
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    user: {
      id: userId,
      fullName: 'Sara',
      email: 'sara@rais.sa',
      phoneNumber: null,
      preferredLanguage: null,
      hasProfileImage: false,
      mustChangePassword: false,
    },
  };
}

/**
 * Answers the two calls made after sign-in or restore: `me/branches`, then `me/permissions` for the branch
 * chosen. Without `isGuardian` or `portals` the answer has no such fields, as from an older API. Test helper only.
 */
export async function flushAccess(
  controller: HttpTestingController,
  branches: MyBranch[] = [],
  permissions: string[] = [],
  isGuardian?: boolean,
  portals?: { portal: Portal | null; portals: Portal[] },
): Promise<void> {
  await tick();
  controller.expectOne((r) => r.url === '/api/v1/identity/me/branches').flush(branches);
  await tick();
  controller
    .expectOne((r) => r.url === '/api/v1/identity/me/permissions')
    .flush({
      branchId: branches[0]?.id ?? null,
      permissions,
      ...(isGuardian !== undefined && { isGuardian }),
      ...portals,
    });
  await tick();
}
