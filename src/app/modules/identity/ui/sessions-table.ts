import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  LoadFailed,
  LoadedView,
  StatusBadge,
  focusAfterRemoval,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { SessionItem } from '../data-access/models';

/** Live sessions: device, address, started, last seen, expiry; the current one marked; end one. */
@Component({
  selector: 'app-sessions-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    TranslocoPipe,
    MatButton,
    StatusBadge,
    DataTable,
    LoadFailed,
    TextLangDirective,
  ],
  template: `
    @if (sessions().failed()) {
      <app-load-failed (retry)="sessions().reload()" />
    } @else if (sessions().value()?.length === 0) {
      <p class="muted">{{ 'identity.sessions.none' | transloco }}</p>
    } @else {
      <app-data-table
        [name]="'identity.users.sessions' | transloco"
        [columns]="columns()"
        [items]="sessions().value() ?? []"
        [loading]="sessions().loading()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('device') {
              <span class="device">
                <span [title]="row.userAgent ?? ''"
                  ><bdi>{{ device(row.userAgent) }}</bdi></span
                >
                @if (row.isCurrent) {
                  <app-status-badge status="current" />
                }
              </span>
            }
            @case ('ipAddress') {
              <bdi dir="ltr">{{ row.ipAddress ?? '—' }}</bdi>
            }
            @case ('actions') {
              @if (!row.isCurrent || allowEndCurrent()) {
                <button matButton type="button" data-removes (click)="end.emit(row)">
                  {{ 'identity.sessions.end' | transloco }}
                </button>
              }
            }
            @default {
              <bdi dir="ltr">{{ row[column.field] | appDate: 'datetime' }}</bdi>
            }
          }
        </ng-template>
      </app-data-table>
    }
  `,
  styles: `
    .device {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px 8px;
    }
  `,
})
export class SessionsTable {
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly sessions = input.required<LoadedView<SessionItem[]>>();
  readonly allowEndCurrent = input(false);
  readonly end = output<SessionItem>();

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'device', header: t('identity.sessions.device') },
      { field: 'ipAddress', header: t('identity.sessions.ip') },
      { field: 'createdAt', header: t('identity.sessions.started') },
      { field: 'lastSeenAt', header: t('identity.sessions.lastSeen') },
      { field: 'expiresAt', header: t('identity.sessions.expires') },
      { field: 'actions', header: t('common.actions'), numeric: true },
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.sessions().value());
  }

  /** A short device label from the user agent: browser on system. */
  protected device(agent: string | null): string {
    if (!agent) {
      return '—';
    }
    const browser = /Edg\//.test(agent)
      ? 'Edge'
      : /Chrome\//.test(agent)
        ? 'Chrome'
        : /Firefox\//.test(agent)
          ? 'Firefox'
          : /Safari\//.test(agent)
            ? 'Safari'
            : agent.split(/[ /]/)[0];
    const system = /Windows/.test(agent)
      ? 'Windows'
      : /Android/.test(agent)
        ? 'Android'
        : /iPhone|iPad/.test(agent)
          ? 'iOS'
          : /Mac OS/.test(agent)
            ? 'macOS'
            : /Linux/.test(agent)
              ? 'Linux'
              : '';
    return system ? `${browser} · ${system}` : browser;
  }
}
