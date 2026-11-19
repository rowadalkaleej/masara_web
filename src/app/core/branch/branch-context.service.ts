import { Injectable, signal } from '@angular/core';

/** The branch the user is currently working in. Sent to the API as `X-Branch-Id`. */
@Injectable({ providedIn: 'root' })
export class BranchContextService {
  private readonly active = signal<string | null>(null);

  readonly activeBranchId = this.active.asReadonly();

  setActiveBranch(branchId: string | null): void {
    this.active.set(branchId);
  }
}
