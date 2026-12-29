import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { StatusBadge, AppDatePipe } from '@shared';
import { SessionItem } from '../data-access/models';

/** Live sessions: device, address, started, last seen, expiry; the current one marked; end one. */
@Component({
  selector: 'app-sessions-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, TranslocoPipe, MatButton, StatusBadge],
  template: `
    @if (sessions().length === 0) {
      <p class="muted">{{ 'identity.sessions.none' | transloco }}</p>
    } @else {
      <div class="scroll">
        <table class="table">
          <thead>
            <tr>
              <th>{{ 'identity.sessions.device' | transloco }}</th>
              <th>{{ 'identity.sessions.ip' | transloco }}</th>
              <th>{{ 'identity.sessions.started' | transloco }}</th>
              <th>{{ 'identity.sessions.lastSeen' | transloco }}</th>
              <th>{{ 'identity.sessions.expires' | transloco }}</th>
              <th>
                <span class="visually-hidden">{{ 'common.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (s of sessions(); track s.id) {
              <tr>
                <td>
                  <span class="agent" [title]="s.userAgent ?? ''">{{ device(s.userAgent) }}</span>
                  @if (s.isCurrent) {
                    <app-status-badge status="current" />
                  }
                </td>
                <td>
                  <bdi dir="ltr">{{ s.ipAddress ?? '—' }}</bdi>
                </td>
                <td>
                  <bdi dir="ltr">{{ s.createdAt | appDate: 'datetime' }}</bdi>
                </td>
                <td>
                  <bdi dir="ltr">{{ s.lastSeenAt | appDate: 'datetime' }}</bdi>
                </td>
                <td>
                  <bdi dir="ltr">{{ s.expiresAt | appDate: 'datetime' }}</bdi>
                </td>
                <td class="end">
                  @if (!s.isCurrent || allowEndCurrent()) {
                    <button matButton type="button" (click)="end.emit(s)">
                      {{ 'identity.sessions.end' | transloco }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    /* position: relative holds the hidden heading of the last column, which else widens the page. */
    .scroll {
      position: relative;
      overflow-x: auto;
    }
    .table {
      inline-size: 100%;
      border-collapse: collapse;
      min-inline-size: 40rem;
    }
    th,
    td {
      text-align: start;
      padding: 8px 10px;
      border-block-end: 1px solid var(--color-border);
      font-size: 13px;
    }
    th {
      font-weight: 500;
      color: #fff;
      background: var(--color-primary);
      white-space: nowrap;
    }
    .agent {
      margin-inline-end: 8px;
    }
    .end {
      text-align: end;
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class SessionsTable {
  readonly sessions = input.required<SessionItem[]>();
  readonly allowEndCurrent = input(false);
  readonly end = output<SessionItem>();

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
