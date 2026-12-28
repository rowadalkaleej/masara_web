import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService } from '@shared';
import { firstValueFrom } from 'rxjs';
import { StudentDetails, SuspensionItem } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { isolate } from './erasure-ui';
import { personName, studentsErrorKey } from './student-ui';
import { SuspendDialog } from './suspend-dialog';

/** In the header of the student file: suspends an active student, and lifts what stands, also once the student left. For who has the permission. */
@Component({
  selector: 'app-student-suspension',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon],
  template: `
    @if (canSuspend()) {
      @if (stands()) {
        <button matButton="outlined" type="button" (click)="lift()">
          <mat-icon svgIcon="play_circle" /> {{ 'students.suspension.lift' | transloco }}
        </button>
      } @else if (student().status === 'Active') {
        <button matButton="outlined" type="button" (click)="suspend()">
          <mat-icon svgIcon="pause_circle" /> {{ 'students.suspension.action' | transloco }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class StudentSuspension {
  private readonly api = inject(StudentsApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly student = input.required<StudentDetails>();
  /** A suspension stands, whatever the status is. */
  readonly stands = input.required<boolean>();
  /** The file has to be read again. */
  readonly changed = output<void>();
  protected readonly canSuspend = computed(() => this.auth.hasPermission(SP.studentsSuspend));

  protected suspend(): void {
    this.dialog
      .open<SuspendDialog, string, boolean>(SuspendDialog, {
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
        // A click outside must not lose what was typed.
        disableClose: true,
        data: this.student().id,
      })
      .afterClosed()
      .subscribe((suspended) => {
        if (!suspended) return;
        this.notifications.success('students.suspension.done');
        this.changed.emit();
      });
  }

  protected async lift(): Promise<void> {
    const { id, status, fullNameAr, fullNameEn } = this.student();
    const ok = await this.confirm.ask({
      titleKey: 'students.suspension.liftTitle',
      messageKey:
        status === 'Suspended'
          ? 'students.suspension.liftMessage'
          : 'students.suspension.liftMessageLeft',
      params: { name: isolate(personName(this.language.code(), fullNameAr, fullNameEn)) },
      acceptKey: 'students.suspension.lift',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.liftSuspension(id));
      this.notifications.success('students.suspension.lifted');
    } catch (e) {
      this.notifications.error(studentsErrorKey(e as ApiError) ?? 'errors.unavailable');
    }
    // Also after a refusal: somebody else may have lifted it.
    this.changed.emit();
  }
}

/** Suspensions with who, when and why: under the header the one that stands, with what it means, and in the history all of them. */
@Component({
  selector: 'app-suspensions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe],
  template: `
    @if (suspensions().length) {
      <section class="card" [attr.aria-labelledby]="titleId()">
        <h2 class="card-title" [id]="titleId()">
          {{
            (isNotice() ? 'students.suspension.notice' : 'students.suspension.history') | transloco
          }}
        </h2>
        <ul>
          @for (s of suspensions(); track s.id) {
            <li>
              <p class="reason">
                <bdi>{{ s.reason }}</bdi>
              </p>
              <p class="muted">
                {{ 'students.suspension.from' | transloco }}
                <bdi dir="ltr">{{ s.suspendedAt | appDate: 'datetime' }}</bdi>
                @if (s.suspendedByName) {
                  · <bdi>{{ s.suspendedByName }}</bdi>
                }
              </p>
              @if (s.endedAt) {
                <p class="muted">
                  {{ 'students.suspension.ended' | transloco }}
                  <bdi dir="ltr">{{ s.endedAt | appDate: 'datetime' }}</bdi>
                  @if (s.endedByName) {
                    · <bdi>{{ s.endedByName }}</bdi>
                  }
                </p>
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    section {
      margin-block-end: 12px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    li + li {
      padding-block-start: 12px;
      border-block-start: 1px solid var(--color-border);
    }
    p {
      margin: 0;
    }
    .reason {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class Suspensions {
  readonly suspensions = input.required<readonly SuspensionItem[]>();
  /** Says what it means that they stand. */
  readonly isNotice = input(false);
  /** Both are on the page while the history is open. */
  protected readonly titleId = computed(() =>
    this.isNotice() ? 'suspension-title' : 'suspensions-title',
  );
}
