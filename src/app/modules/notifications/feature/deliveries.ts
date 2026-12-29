import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  PageHeader,
  PageQuery,
  Tag,
  TagTone,
  inlineApiErrorKey,
  translationChanges,
} from '@shared';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { DeliveryItem, NotificationsApi, Page } from '../data-access/notifications.api';

const EMPTY: Page<DeliveryItem> = { items: [], page: 1, pageSize: 50, totalCount: 0 };

const TONES: Record<DeliveryItem['status'], TagTone> = {
  Pending: 'warning',
  Sent: 'success',
  Failed: 'danger',
  PortalClosed: 'neutral',
};

/** The delivery log: every message sent on a channel, with the destination masked; a failed one can be retried. */
@Component({
  selector: 'app-deliveries',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    Tag,
    AppDatePipe,
    MatFormField,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="'notifications.deliveries.title' | transloco"
      [subtitle]="'notifications.deliveries.subtitle' | transloco"
    />
    <p class="alert alert-warning" role="status">{{ 'notifications.draftNotice' | transloco }}</p>
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'notifications.channel' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="channel()"
            (ngModelChange)="channel.set($event)"
            [aria-label]="'notifications.channel' | transloco"
            [placeholder]="'notifications.channel' | transloco"
          >
            <mat-option [value]="null">{{ 'notifications.all' | transloco }}</mat-option>
            @for (c of channels; track c) {
              <mat-option [value]="c">{{ 'notifications.channels.' + c | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'notifications.deliveries.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="status.set($event)"
            [aria-label]="'notifications.deliveries.status' | transloco"
            [placeholder]="'notifications.deliveries.status' | transloco"
          >
            <mat-option [value]="null">{{ 'notifications.all' | transloco }}</mat-option>
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{
                'notifications.deliveries.statuses.' + s | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('createdAt') {
            <bdi dir="ltr">{{ row.createdAt | appDate: 'datetime' }}</bdi>
          }
          @case ('templateKey') {
            {{ 'notifications.keys.' + row.templateKey.replace('.', '_') | transloco }}
          }
          @case ('channel') {
            {{ 'notifications.channels.' + row.channel | transloco }}
          }
          @case ('destination') {
            <span dir="ltr">{{ row.destination ?? '—' }}</span>
          }
          @case ('status') {
            <app-tag [tone]="toneOf(row.status)">{{
              'notifications.deliveries.statuses.' + row.status | transloco
            }}</app-tag>
          }
          @case ('actions') {
            @if (row.status === 'Failed') {
              <button matButton type="button" (click)="retry(row)">
                {{ 'notifications.deliveries.retry' | transloco }}
              </button>
            }
          }
          @default {
            {{ row[column.field] }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'notifications.deliveries.empty' | transloco" />
    </app-data-table>
  `,
})
export class DeliveriesPage {
  private readonly api = inject(NotificationsApi);
  private readonly transloco = inject(TranslocoService);
  private readonly notifications = inject(NotificationService);
  protected readonly channels = ['Sms', 'Email', 'WhatsApp'];
  protected readonly statuses = ['Pending', 'Sent', 'Failed', 'PortalClosed'];
  protected readonly channel = signal<string | null>(null);
  protected readonly status = signal<string | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 50 });
  private readonly reload = signal(0);
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'createdAt', header: t('notifications.deliveries.when'), width: '11rem' },
      { field: 'templateKey', header: t('notifications.deliveries.event') },
      { field: 'channel', header: t('notifications.channel'), width: '7rem' },
      { field: 'destination', header: t('notifications.deliveries.destination') },
      { field: 'status', header: t('notifications.deliveries.status'), width: '13rem' },
      { field: 'attempts', header: t('notifications.deliveries.attempts'), width: '6rem' },
      { field: 'actions', header: t('common.actions'), width: '8rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.channel),
      toObservable(this.status),
      toObservable(this.paging),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([channel, status, paging]) =>
        this.api.deliveries({ channel, status, ...paging }).pipe(
          catchError(() => of(EMPTY)),
          map((p) => p),
        ),
      ),
      startWith(EMPTY),
    ),
    { requireSync: true },
  );

  protected toneOf(status: DeliveryItem['status']): TagTone {
    return TONES[status];
  }

  protected retry(row: DeliveryItem): void {
    this.api.retry(row.id).subscribe({
      next: ({ status }) => {
        if (status === 'PortalClosed') {
          this.notifications.info('notifications.deliveries.notSent');
        } else {
          this.notifications.success('notifications.deliveries.retried');
        }
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
