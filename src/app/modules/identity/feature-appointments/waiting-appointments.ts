import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { loadReasonDialog } from '@modules/diagnosis';
import { personName } from '@modules/students';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  Loaded,
  LoadFailed,
  PageHeader,
  Tag,
  translationChanges,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { catchError, firstValueFrom, map, of, throwError } from 'rxjs';
import { IdentityApi } from '../data-access/identity.api';
import { WaitingAppointment } from '../data-access/models';
import { inlineErrorKey } from '../ui/errors';
import { LocalNamePipe, localName } from '../ui/local-name';
import { PersonNamePipe } from '../ui/person-name';

const USER_INACTIVE = 'identity.supervisor_appointments.user_inactive';

/** Keeps the direction of a name inside a sentence, as `<bdi>` does in a template. */
const isolate = (text: string) => `\u2068${text}\u2069`;

/** The appointments of Supervisors that wait in the branches of a Branch Manager, who approves or declines each. */
@Component({
  selector: 'app-waiting-appointments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatButton,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    AppDatePipe,
    LocalNamePipe,
    PersonNamePipe,
    Tag,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'identity.appointments.title' | transloco"
      [subtitle]="'identity.appointments.subtitle' | transloco"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (appointments.failed()) {
      <app-load-failed (retry)="appointments.reload()" />
    } @else {
      <app-data-table
        [name]="'identity.appointments.title' | transloco"
        [columns]="columns()"
        [items]="appointments.value() ?? []"
        [totalCount]="appointments.value()?.length ?? 0"
        [paginated]="false"
        [loading]="appointments.loading()"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('user') {
              <bdi>{{ row.user | personName }}</bdi>
              @if (!row.userIsActive) {
                <app-tag>{{ 'identity.appointments.userInactive' | transloco }}</app-tag>
              }
            }
            @case ('branch') {
              <bdi>{{ row.branch | localName }}</bdi>
            }
            @case ('appointedBy') {
              <bdi>{{ row.appointedBy | personName }}</bdi>
            }
            @case ('appointedAt') {
              <bdi>{{ row.appointedAt | appDate }}</bdi>
            }
            @case ('actions') {
              <span class="actions">
                <button
                  matButton="outlined"
                  type="button"
                  [appWaits]="busy()"
                  [attr.aria-label]="
                    'identity.appointments.declineOf' | transloco: { name: (row.user | personName) }
                  "
                  (click)="decline(row)"
                >
                  {{ 'identity.appointments.decline' | transloco }}
                </button>
                <button
                  matButton="filled"
                  type="button"
                  [appWaits]="busy()"
                  [attr.aria-label]="
                    'identity.appointments.approveOf' | transloco: { name: (row.user | personName) }
                  "
                  (click)="approve(row)"
                >
                  {{ 'identity.appointments.approve' | transloco }}
                </button>
              </span>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'identity.appointments.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    .actions {
      display: inline-flex;
      gap: 8px;
      padding-block: 4px;
    }
  `,
})
export class WaitingAppointments {
  private readonly api = inject(IdentityApi);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly appointments = Loaded.now(() => this.api.appointmentsToDecide());
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'user', header: t('identity.appointments.user') },
      { field: 'branch', header: t('identity.users.branch') },
      { field: 'appointedBy', header: t('identity.access.appointedBy') },
      { field: 'appointedAt', header: t('identity.appointments.appointedAt') },
      { field: 'actions', header: t('identity.appointments.actions'), numeric: true },
    ];
  });

  protected approve({ id }: WaitingAppointment): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.approveAppointment(id).subscribe({
      next: () => this.decided('identity.appointments.approved'),
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(inlineErrorKey(error));
        // Somebody else decided or withdrew it, or deactivated the account: what stands here is out of date.
        if (error.status === 404 || error.code === USER_INACTIVE) this.appointments.reload();
      },
    });
  }

  protected async decline({ id, user, branch }: WaitingAppointment): Promise<void> {
    this.error.set(null);
    const language = this.language.code();
    const { ReasonDialog, reasonDialog } = await loadReasonDialog();
    const ref = this.dialog.open(
      ReasonDialog<ApiError | null>,
      reasonDialog<ApiError | null>({
        titleKey: 'identity.appointments.declineTitle',
        introKey: 'identity.appointments.declineIntro',
        labelKey: 'identity.appointments.reason',
        actionKey: 'identity.appointments.decline',
        params: {
          name: isolate(personName(language, user.fullName, user.fullNameEn)),
          branch: isolate(localName(language, branch.nameAr, branch.nameEn)),
        },
        required: true,
        // One that somebody else decided or withdrew closes the dialog too: the page says so.
        send: (reason) =>
          this.api.declineAppointment(id, reason!).pipe(
            map(() => null),
            catchError((e: ApiError) => (e.status === 404 ? of(e) : throwError(() => e))),
          ),
      }),
    );
    const result = await firstValueFrom(ref.afterClosed());
    if (!result) return;
    const refused: ApiError | null = 'error' in result ? result.error : result.done;
    if (refused) {
      this.error.set(inlineErrorKey(refused));
      this.appointments.reload();
    } else {
      this.decided('identity.appointments.declined');
    }
  }

  private decided(saidKey: string): void {
    this.busy.set(false);
    this.notifications.success(saidKey);
    this.appointments.reload();
  }
}
