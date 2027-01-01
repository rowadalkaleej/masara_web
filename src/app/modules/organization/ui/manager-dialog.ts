import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError } from '@core';
import { WaitsDirective, staysOpenWhile } from '@shared';
import { BranchDetails } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { inlineErrorKey } from './errors';
import { UserPicker } from './user-picker';

/**
 * Set or clear a branch's manager. Only active users are offered. Setting a manager grants no role
 * (decision D1); the details page warns when the manager does not hold Branch Manager there.
 * Closes with the updated branch, `null` when the branch changed meanwhile (reload it), or nothing when
 * cancelled.
 */
@Component({
  selector: 'app-manager-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    UserPicker,
    MatButton,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'organization.manager.title' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'organization.manager.note' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-user-picker
        inputId="manager"
        [label]="'organization.fields.manager' | transloco"
        [(value)]="userId"
      />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (branch.manager) {
        <button matButton type="button" class="clear" [appWaits]="saving()" (click)="save(null)">
          {{ 'organization.manager.clear' | transloco }}
        </button>
      }
      <button matButton mat-dialog-close type="button" [appWaits]="saving()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button
        matButton="filled"
        type="button"
        [appWaits]="saving()"
        [notNow]="!userId() && 'organization.manager.choose'"
        (click)="save(userId())"
      >
        {{ 'common.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      min-width: min(28rem, calc(100vw - 80px));
    }
    .clear {
      margin-inline-end: auto;
    }
  `,
})
export class ManagerDialog implements AfterViewInit {
  private readonly api = inject(OrganizationApi);
  private readonly ref = inject(MatDialogRef<ManagerDialog, BranchDetails | null>);
  protected readonly branch = inject<BranchDetails>(MAT_DIALOG_DATA);

  private readonly picker = viewChild.required(UserPicker);
  protected readonly userId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    staysOpenWhile(() => this.saving());
  }

  ngAfterViewInit(): void {
    const m = this.branch.manager;
    if (m?.isActive) {
      const { userId, fullName, fullNameEn, email } = m;
      this.picker().show({ id: userId, fullName, fullNameEn, email });
    }
  }

  protected save(userId: string | null): void {
    this.saving.set(true);
    this.error.set(null);
    this.api.setManager(this.branch.id, userId, this.branch.version).subscribe({
      next: (updated) => this.ref.close(updated),
      error: (error: ApiError) => {
        if (error.code === 'common.concurrency_conflict') {
          this.ref.close(null);
          return;
        }
        this.saving.set(false);
        this.error.set(inlineErrorKey(error));
      },
    });
  }
}
