import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, Portal, toParams } from '@core';
import { Observable } from 'rxjs';

export interface NotificationItem {
  id: string;
  templateKey: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  link: string | null;
  studentId: string | null;
  createdAt: string;
  readAt: string | null;
  /** Since when nothing waits for the reader, because somebody dealt with it. */
  handledAt: string | null;
  /** The portal its link belongs to; null without a link. */
  portal: Portal | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface MyNotifications {
  /** Those neither read nor handled. */
  unreadCount: number;
  page: Page<NotificationItem>;
}

export type Channel = 'Sms' | 'Email' | 'WhatsApp' | 'InApp';

export interface TemplateItem {
  id: string;
  key: string;
  channel: Channel;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  isActive: boolean;
  version: number;
}

export interface TemplateInput {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  isActive: boolean;
}

export interface DeliveryItem {
  id: string;
  notificationId: string;
  userId: string;
  templateKey: string;
  channel: Channel;
  destination: string | null;
  /** `PortalClosed`: for a guardian while the Guardian portal was closed. It is not sent later either. */
  status: 'Pending' | 'Sent' | 'Failed' | 'PortalClosed';
  attempts: number;
  lastError: string | null;
  createdAt: string;
  sentAt: string | null;
}

export const NP = {
  templatesManage: 'notifications.templates.manage',
  deliveriesView: 'notifications.deliveries.view',
} as const;

/** Typed access to `/api/v1/notifications` (students plan, notifications.md). */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/notifications`;

  mine(query: { unread?: boolean; page: number; pageSize: number }): Observable<MyNotifications> {
    return this.http.get<MyNotifications>(`${this.base}/me`, { params: toParams(query) });
  }

  markRead(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/me/${id}/read`, null);
  }

  markAllRead(): Observable<void> {
    return this.http.post<void>(`${this.base}/me/read-all`, null);
  }

  templates(): Observable<TemplateItem[]> {
    return this.http.get<TemplateItem[]>(`${this.base}/templates`);
  }

  updateTemplate(t: TemplateItem, input: TemplateInput): Observable<TemplateItem> {
    return this.http.put<TemplateItem>(`${this.base}/templates/${t.id}`, input, {
      headers: { 'If-Match': `"${t.version}"` },
    });
  }

  deliveries(query: {
    status?: string | null;
    channel?: string | null;
    page: number;
    pageSize: number;
  }): Observable<Page<DeliveryItem>> {
    return this.http.get<Page<DeliveryItem>>(`${this.base}/deliveries`, {
      params: toParams(query),
    });
  }

  retry(id: string): Observable<DeliveryItem> {
    return this.http.post<DeliveryItem>(`${this.base}/deliveries/${id}/retry`, null);
  }
}
