import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { usageKindKey } from '@shared';
import { UsageItem } from '../data-access/models';

export interface InUseDialogData {
  /** `category` or `diagnosis`. */
  subject: 'category' | 'diagnosis';
  name: string;
  usage: UsageItem[];
}

/** Reads the `usage` list of a 409 `…in_use` answer (backend.md §5). */
export function usageOf(error: ApiError): UsageItem[] {
  const usage = error.args?.['usage'];
  return Array.isArray(usage)
    ? usage.filter(
        (u): u is UsageItem =>
          !!u && typeof u.kind === 'string' && typeof u.count === 'number' && u.count > 0,
      )
    : [];
}

/** The "delete them first" message of C4: what still uses the item, with counts. */
@Component({
  selector: 'app-dx-in-use-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.inUse.title' | transloco }}</h2>
    <mat-dialog-content>
      <p>{{ 'diagnosis.inUse.' + data.subject | transloco: { name: data.name } }}</p>
      <ul class="usage">
        @for (u of data.usage; track u.kind) {
          <li>
            <span>{{ kindKey(u.kind) | transloco }}</span>
            <strong>{{ u.count }}</strong>
          </li>
        }
      </ul>
      <p>{{ 'diagnosis.inUse.hint' | transloco }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="filled" type="button" mat-dialog-close cdkFocusInitial>
        {{ 'diagnosis.inUse.ok' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .usage {
      list-style: none;
      padding: 0;
      margin: 12px 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .usage li {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 6px 10px;
      border-radius: 6px;
      background: var(--color-surface-muted);
    }
  `,
})
export class InUseDialog {
  protected readonly data = inject<InUseDialogData>(MAT_DIALOG_DATA);
  protected kindKey(kind: string): string {
    return usageKindKey(kind);
  }
}
