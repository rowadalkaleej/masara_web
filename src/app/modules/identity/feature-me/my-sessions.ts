import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import { ConfirmService, PageHeader } from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { SessionItem } from '../data-access/models';
import { inlineErrorKey } from '../ui/errors';
import { SessionsTable } from '../ui/sessions-table';

/** My sessions: where I am signed in, this one marked; end any other (a lost phone, a shared computer). */
@Component({
  selector: 'app-my-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, SessionsTable],
  template: `
    <app-page-header
      [title]="'identity.sessions.mineTitle' | transloco"
      [subtitle]="'identity.sessions.mineSubtitle' | transloco"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <div class="card">
      <app-sessions-table [sessions]="sessions()" (end)="end($event)" />
    </div>
  `,
})
export class MySessions implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  protected readonly sessions = signal<SessionItem[]>([]);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected async end(session: SessionItem): Promise<void> {
    if (
      !(await this.confirm.ask({
        titleKey: 'identity.sessions.end',
        messageKey: 'identity.sessions.endConfirm',
        danger: true,
      }))
    ) {
      return;
    }
    this.api.revokeMySession(session.id).subscribe({
      next: () => {
        this.notifications.success('identity.sessions.ended');
        this.load();
      },
      error: (error: ApiError) => this.error.set(inlineErrorKey(error)),
    });
  }

  private load(): void {
    this.api.mySessions().subscribe((s) => this.sessions.set(s));
  }
}
