import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import {
  GuardianPortal,
  HistoryQuery,
  Page,
  SettingCategoryItem,
  SettingChange,
  SettingRow,
  SettingValue,
  SettingsTarget,
} from './models';

/** Typed access to `/api/v1/configuration`. */
@Injectable({ providedIn: 'root' })
export class ConfigurationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/configuration`;

  categories(): Observable<SettingCategoryItem[]> {
    return this.http.get<SettingCategoryItem[]>(`${this.base}/categories`);
  }

  settings(target: SettingsTarget): Observable<SettingRow[]> {
    return this.http.get<SettingRow[]>(`${this.base}/settings/${path(target)}`);
  }

  /** Sets this level's own value. `version` is the row's token (0 when it had none). */
  set(
    key: string,
    target: SettingsTarget,
    value: SettingValue,
    version: number,
  ): Observable<SettingRow> {
    return this.http.put<SettingRow>(
      `${this.base}/settings/${encodeURIComponent(key)}/${path(target)}`,
      { value },
      { headers: { 'If-Match': `"${version}"` } },
    );
  }

  /** Removes the override, restoring the inherited value (BR-CFG-006). */
  remove(key: string, target: SettingsTarget): Observable<SettingRow> {
    return this.http.delete<SettingRow>(
      `${this.base}/settings/${encodeURIComponent(key)}/${path(target)}`,
    );
  }

  guardianPortal(): Observable<GuardianPortal> {
    return this.http.get<GuardianPortal>(`${this.base}/guardian-portal`);
  }

  /** Closes it, with these notes. */
  closeGuardianPortal(noteAr: string, noteEn: string): Observable<GuardianPortal> {
    return this.http.post<GuardianPortal>(`${this.base}/guardian-portal/close`, { noteAr, noteEn });
  }

  /** The notes alone, while it is closed. Refused with 409 when somebody opened it meanwhile. */
  saveGuardianPortalNote(noteAr: string, noteEn: string): Observable<GuardianPortal> {
    return this.http.put<GuardianPortal>(`${this.base}/guardian-portal/note`, { noteAr, noteEn });
  }

  openGuardianPortal(): Observable<GuardianPortal> {
    return this.http.post<GuardianPortal>(`${this.base}/guardian-portal/open`, null);
  }

  history(query: HistoryQuery): Observable<Page<SettingChange>> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(query)) {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(name, String(value));
      }
    }
    return this.http.get<Page<SettingChange>>(`${this.base}/history`, { params });
  }
}

function path(target: SettingsTarget): string {
  return target.level === 'branch' ? `branches/${target.branchId}` : target.level;
}
