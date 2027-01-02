import { ChangeDetectionStrategy, Component, Signal, computed, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  MenuAction,
  TextLangDirective,
  PersonNamePipe,
  personName,
} from '@shared';
import { firstValueFrom } from 'rxjs';
import { StudentDetails, StudentInBranch, SuspensionItem } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { isolate } from './erasure-ui';
import { StudentPermissions } from './student-permissions';
import { studentsErrorKey } from './student-ui';
import { SuspendDialog } from './suspend-dialog';

/** What the actions for a suspension are about. */
export interface SuspensionTarget {
  permissions: StudentPermissions;
  student: Signal<StudentDetails | null>;
  /** A suspension stands, whatever the status is. */
  stands: Signal<boolean>;
  /** The file has to be read again. */
  changed: () => void;
}

/**
 * On the student file, for who has the permission: suspends an active student, and lifts what stands, also once the student left. Call it
 * in an injection context.
 */
export function suspensionActions({
  permissions,
  student,
  stands,
  changed,
}: SuspensionTarget): Signal<MenuAction[]> {
  const api = inject(StudentsApi);
  const dialog = inject(MatDialog);
  const confirm = inject(ConfirmService);
  const language = inject(LanguageService);
  const notifications = inject(NotificationService);

  const suspend = ({ id, branchId }: StudentDetails): void => {
    dialog
      .open<SuspendDialog, StudentInBranch, boolean>(SuspendDialog, {
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
        // A click outside must not lose what was typed.
        disableClose: true,
        data: { id, branchId },
      })
      .afterClosed()
      .subscribe((suspended) => {
        if (!suspended) return;
        notifications.success('students.suspension.done');
        changed();
      });
  };

  const lift = async (s: StudentDetails): Promise<void> => {
    const { status, fullNameAr, fullNameEn } = s;
    const ok = await confirm.ask({
      titleKey: 'students.suspension.liftTitle',
      messageKey:
        status === 'Suspended'
          ? 'students.suspension.liftMessage'
          : 'students.suspension.liftMessageLeft',
      params: { name: isolate(personName(language.code(), fullNameAr, fullNameEn)) },
      acceptKey: 'students.suspension.lift',
    });
    if (!ok) return;
    try {
      await firstValueFrom(api.liftSuspension(s));
      notifications.success('students.suspension.lifted');
    } catch (e) {
      notifications.error(studentsErrorKey(e as ApiError) ?? 'errors.unavailable');
    }
    // Also after a refusal: somebody else may have lifted it.
    changed();
  };

  return computed(() => {
    const s = student();
    if (!s || !permissions.has(SP.studentsSuspend)) return [];
    if (stands()) {
      const labelKey = 'students.suspension.lift';
      return [{ key: 'lift', labelKey, icon: 'play_circle', run: () => void lift(s) }];
    }
    if (s.status !== 'Active') return [];
    const labelKey = 'students.suspension.action';
    return [{ key: 'suspend', labelKey, icon: 'pause_circle', run: () => suspend(s) }];
  });
}

/** Suspensions with who, when and why: under the header the one that stands, with what it means, and in the history all of them. */
@Component({
  selector: 'app-suspensions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PersonNamePipe, TranslocoPipe, AppDatePipe, TextLangDirective],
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
                @if (s.isSuspendedByHidden) {
                  · {{ 'audit.nameUnavailable' | transloco }}
                } @else if (s.suspendedByName) {
                  · <bdi>{{ s | personName: 'suspendedBy' }}</bdi>
                }
              </p>
              @if (s.endedAt) {
                <p class="muted">
                  {{ 'students.suspension.ended' | transloco }}
                  <bdi dir="ltr">{{ s.endedAt | appDate: 'datetime' }}</bdi>
                  @if (s.isEndedByHidden) {
                    · {{ 'audit.nameUnavailable' | transloco }}
                  } @else if (s.endedByName) {
                    · <bdi>{{ s | personName: 'endedBy' }}</bdi>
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
