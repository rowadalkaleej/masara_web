import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Loaded, Tag } from '@shared';
import { map } from 'rxjs';
import { ErasureApi } from '../data-access/erasure.api';
import { StudentDetails } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { ERASURE_DIALOG } from './erasure-ui';
import { HoldDialog, HoldDialogData } from './hold-dialog';
import { holdLifter } from './lift-hold';
import { RecordRequestDialog } from './record-request-dialog';

/**
 * In the header of the student file: records a request for erasure, or leads to the one that is open, and for who decides
 * the hold with its state. When the state could not be read, nothing is offered that depends on it.
 */
@Component({
  selector: 'app-student-erasure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, Tag, MatButton, MatIcon],
  template: `
    @if (openRequest.value(); as open) {
      @if (open.exists) {
        <a matButton="outlined" routerLink="/students/erasure">
          {{ 'students.erasure.request.isOpen' | transloco }}
        </a>
      } @else if (canRequest()) {
        <button matButton="outlined" type="button" (click)="record()">
          <mat-icon svgIcon="person_remove" />
          {{ 'students.erasure.request.record' | transloco }}
        </button>
      }
    }
    @if (hold.value(); as h) {
      @if (h.stands) {
        <app-tag tone="warning">{{
          'students.erasure.hold.stands'
            | transloco: { reason: 'students.erasure.hold.reasons.' + h.stands.reason | transloco }
        }}</app-tag>
        <button matButton="outlined" type="button" (click)="lift()">
          {{ 'students.erasure.hold.lift' | transloco }}
        </button>
      } @else {
        <button matButton="outlined" type="button" (click)="place()">
          <mat-icon svgIcon="front_hand" /> {{ 'students.erasure.hold.action' | transloco }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    app-tag {
      align-self: center;
    }
  `,
})
export class StudentErasure {
  private readonly api = inject(ErasureApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly liftHold = holdLifter();

  readonly student = input.required<StudentDetails>();
  /** The file is read again after each change of it, which says nothing new here. */
  private readonly studentId = computed(() => this.student().id);

  protected readonly canRequest = computed(() => this.auth.hasPermission(SP.erasureRequest));
  private readonly canDecide = computed(() => this.auth.hasPermission(SP.erasureDecide));

  protected readonly openRequest = Loaded.following(() =>
    this.canRequest() || this.canDecide()
      ? this.api
          .requests({ open: true, studentId: this.studentId(), page: 1, pageSize: 1 })
          .pipe(map((p) => ({ exists: p.totalCount > 0 })))
      : null,
  );
  protected readonly hold = Loaded.following(() =>
    this.canDecide()
      ? this.api.holds(this.studentId()).pipe(map(([stands]) => ({ stands: stands ?? null })))
      : null,
  );

  protected record(): void {
    this.dialog
      .open<RecordRequestDialog, StudentDetails, boolean>(RecordRequestDialog, {
        ...ERASURE_DIALOG,
        data: this.student(),
      })
      .afterClosed()
      .subscribe((recorded) => {
        if (recorded) this.notifications.success('students.erasure.request.recorded');
        this.openRequest.reload();
      });
  }

  protected place(): void {
    const { id: studentId, fullNameAr, fullNameEn } = this.student();
    this.dialog
      .open<HoldDialog, HoldDialogData, boolean>(HoldDialog, {
        ...ERASURE_DIALOG,
        data: { studentId, fullNameAr, fullNameEn },
      })
      .afterClosed()
      .subscribe((placed) => {
        if (placed) this.notifications.success('students.erasure.hold.placed');
        this.hold.reload();
      });
  }

  protected async lift(): Promise<void> {
    const { id, fullNameAr, fullNameEn } = this.student();
    if (await this.liftHold(id, fullNameAr, fullNameEn)) this.hold.reload();
  }
}
