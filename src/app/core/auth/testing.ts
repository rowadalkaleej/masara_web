import { HttpTestingController } from '@angular/common/http/testing';
import { MyBranch } from '../branch/branch-context.service';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Answers the two calls made after sign-in or restore: `me/branches`, then `me/permissions` for the branch
 * chosen. Without `isGuardian` the answer has no such field, as from an older API. Test helper only.
 */
export async function flushAccess(
  controller: HttpTestingController,
  branches: MyBranch[] = [],
  permissions: string[] = [],
  isGuardian?: boolean,
): Promise<void> {
  await tick();
  controller.expectOne('/api/v1/identity/me/branches').flush(branches);
  await tick();
  controller
    .expectOne((r) => r.url === '/api/v1/identity/me/permissions')
    .flush({
      branchId: branches[0]?.id ?? null,
      permissions,
      ...(isGuardian !== undefined && { isGuardian }),
    });
  await tick();
}
