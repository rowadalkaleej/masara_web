import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  Loaded,
  StatusBadge,
  WaitsDirective,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { Observable, firstValueFrom } from 'rxjs';
import { RoomItem } from '../data-access/models';
import { SchedulingApi } from '../data-access/scheduling.api';
import { schedulingErrorKey } from '../ui/scheduling-forms';
import { SettingsCard } from '../ui/settings-card';
import { RoomDialog, RoomDialogData, RoomDialogResult } from './room-dialog';

/** The Rooms of a branch. A Room is deactivated, never deleted, and can be activated again. */
@Component({
  selector: 'app-rooms-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    SettingsCard,
    DataTable,
    EmptyState,
    StatusBadge,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-settings-card
      [title]="'education.scheduling.rooms.title' | transloco"
      [failed]="rooms.failed()"
      [failedText]="'education.scheduling.rooms.failed' | transloco"
      (retry)="rooms.reload()"
    >
      <button actions matButton="outlined" type="button" (click)="edit()">
        <mat-icon svgIcon="add" /> {{ 'education.scheduling.rooms.add' | transloco }}
      </button>
      <app-data-table
        [name]="'education.scheduling.rooms.title' | transloco"
        [columns]="columns()"
        [items]="rooms.value() ?? []"
        [loading]="rooms.loading()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              <bdi>{{ row.name }}</bdi>
            }
            @case ('status') {
              <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
            }
            @case ('actions') {
              <button
                matIconButton
                type="button"
                [attr.aria-label]="
                  'education.scheduling.rooms.renameNamed' | transloco: { name: row.name }
                "
                [appWaits]="waits()"
                (click)="edit(row)"
              >
                <mat-icon svgIcon="edit" />
              </button>
              <!-- One button for both, so that it keeps the focus when the Room changes. -->
              <button
                matIconButton
                type="button"
                [attr.aria-label]="
                  (row.isActive
                    ? 'education.scheduling.rooms.deactivateNamed'
                    : 'education.scheduling.rooms.activateNamed'
                  ) | transloco: { name: row.name }
                "
                [appWaits]="waits()"
                (click)="row.isActive ? deactivate(row) : activate(row)"
              >
                <mat-icon [svgIcon]="row.isActive ? 'block' : 'check_circle'" />
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'education.scheduling.rooms.empty' | transloco" />
      </app-data-table>
    </app-settings-card>
  `,
})
export class RoomsCard implements OnInit {
  private readonly api = inject(SchedulingApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly branchId = input.required<string>();

  protected readonly rooms = new Loaded(() => this.api.rooms(this.branchId()));
  /** While a Room is being activated or deactivated. */
  private readonly busy = signal(false);
  protected readonly waits = computed(() => this.busy() || this.rooms.loading());
  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t('education.scheduling.rooms.name') },
      { field: 'status', header: t('definitions.fields.status'), width: '8rem' },
      { field: 'actions', header: t('common.actions'), width: '8rem', numeric: true },
    ];
  });

  ngOnInit(): void {
    this.rooms.reload();
  }

  protected async edit(room?: RoomItem): Promise<void> {
    const ref = this.dialog.open<RoomDialog, RoomDialogData, RoomDialogResult>(RoomDialog, {
      data: { branchId: this.branchId(), room },
      width: '28rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    const saved = await firstValueFrom(ref.afterClosed());
    if (saved === 'activated') {
      this.notifications.success('education.scheduling.rooms.activated');
    } else if (saved) {
      this.notifications.success(
        room ? 'education.scheduling.rooms.renamed' : 'education.scheduling.rooms.added',
      );
    }
    // Also after a cancelled rename: it may have found that someone else renamed the Room.
    if (saved || room) this.rooms.reload();
  }

  protected async deactivate(room: RoomItem): Promise<void> {
    const branchId = this.branchId();
    const ok = await this.confirm.ask({
      titleKey: 'education.scheduling.rooms.deactivate',
      messageKey: 'education.scheduling.rooms.deactivateMessage',
      params: { name: room.name },
      acceptKey: 'education.scheduling.rooms.deactivate',
      danger: true,
    });
    if (!ok) return;
    this.change(
      () => this.api.deactivateRoom(branchId, room.id),
      'education.scheduling.rooms.deactivated',
    );
  }

  /** Not confirmed first: nothing is lost by it. */
  protected activate(room: RoomItem): void {
    this.change(
      () => this.api.activateRoom(this.branchId(), room.id),
      'education.scheduling.rooms.activated',
    );
  }

  private change(send: () => Observable<void>, doneKey: string): void {
    // A double click comes before the button waits.
    if (this.busy()) return;
    this.busy.set(true);
    send().subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(doneKey);
        this.rooms.reload();
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        const key = schedulingErrorKey(e);
        if (key) this.notifications.error(key, e.args);
        this.rooms.reload();
      },
    });
  }
}
