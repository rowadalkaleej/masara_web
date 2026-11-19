import { Injectable, signal } from '@angular/core';

export type NotificationSeverity = 'success' | 'info' | 'warn' | 'error';

export interface AppNotification {
  id: number;
  severity: NotificationSeverity;
  /** Translation key; the toast host translates it. */
  messageKey: string;
  params?: Record<string, unknown>;
}

/**
 * App-wide toast queue. Core code (interceptors, auth) and features push here; the shell's toast host
 * (in `@shared/ui`) displays and then dismisses each one. Kept free of any UI library.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 1;
  private readonly queue = signal<readonly AppNotification[]>([]);

  readonly notifications = this.queue.asReadonly();

  success(messageKey: string, params?: Record<string, unknown>): void {
    this.push('success', messageKey, params);
  }

  info(messageKey: string, params?: Record<string, unknown>): void {
    this.push('info', messageKey, params);
  }

  warn(messageKey: string, params?: Record<string, unknown>): void {
    this.push('warn', messageKey, params);
  }

  error(messageKey: string, params?: Record<string, unknown>): void {
    this.push('error', messageKey, params);
  }

  dismiss(id: number): void {
    this.queue.update((items) => items.filter((n) => n.id !== id));
  }

  private push(
    severity: NotificationSeverity,
    messageKey: string,
    params?: Record<string, unknown>,
  ): void {
    const notification: AppNotification = { id: this.nextId++, severity, messageKey, params };
    this.queue.update((items) => [...items, notification]);
  }
}
