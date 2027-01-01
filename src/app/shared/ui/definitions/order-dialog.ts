import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective } from '../../directives/waits.directive';
import { LocalNamePipe } from '../../pipes/local-name';
import { TextLangDirective } from '../../directives/text-lang.directive';

export interface OrderItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

export interface OrderDialogData {
  title: string;
  items: OrderItem[];
}

/**
 * Reorders a short list of siblings (stages, grades of a stage, levels, support levels): drag by the handle, or
 * "Move up" / "Move down" from the keyboard. Closes with the new order of ids, or nothing when cancelled.
 */
@Component({
  selector: 'app-order-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatIconButton,
    MatIcon,
    TranslocoPipe,
    LocalNamePipe,
    TextLangDirective,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <ol class="list" cdkDropList (cdkDropListDropped)="drop($event)">
        @for (item of items(); track item.id; let i = $index; let last = $last) {
          <li class="row" cdkDrag [class.inactive]="!item.isActive">
            <mat-icon cdkDragHandle svgIcon="drag_indicator" class="handle" />
            <span class="seq">{{ i + 1 }}</span>
            <span class="code" dir="ltr">{{ item.code }}</span>
            <span class="name"
              ><bdi>{{ item | localName }}</bdi></span
            >
            <button
              matIconButton
              type="button"
              [disabled]="i === 0"
              (click)="move(i, -1)"
              [attr.aria-label]="('definitions.order.up' | transloco) + ' ' + (item | localName)"
            >
              <mat-icon svgIcon="arrow_upward" />
            </button>
            <button
              matIconButton
              type="button"
              [disabled]="last"
              (click)="move(i, 1)"
              [attr.aria-label]="('definitions.order.down' | transloco) + ' ' + (item | localName)"
            >
              <mat-icon svgIcon="arrow_downward" />
            </button>
          </li>
        }
      </ol>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [appWaits]="false"
        [notNow]="!changed() && 'common.nothingToSave'"
        (click)="save()"
      >
        {{ 'definitions.order.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      min-inline-size: min(28rem, 80vw);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 8px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md, 6px);
      margin-block-end: 8px;
      background: var(--color-surface);
    }
    .inactive {
      opacity: 0.6;
    }
    .handle {
      cursor: grab;
      color: var(--color-text-muted);
    }
    .seq {
      inline-size: 1.5rem;
      text-align: center;
      font-weight: 600;
    }
    .code {
      font-family: var(--font-mono, monospace);
      color: var(--color-text-muted);
      font-size: 12px;
    }
    .name {
      flex: 1;
    }
  `,
})
export class OrderDialog {
  protected readonly data = inject<OrderDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderDialog, string[]>);

  protected readonly items = signal([...this.data.items]);
  protected readonly changed = signal(false);

  protected drop(event: CdkDragDrop<OrderItem[]>): void {
    const next = [...this.items()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    this.set(next);
  }

  protected move(index: number, delta: number): void {
    const next = [...this.items()];
    moveItemInArray(next, index, index + delta);
    this.set(next);
  }

  protected save(): void {
    this.ref.close(this.items().map((i) => i.id));
  }

  private set(next: OrderItem[]): void {
    this.items.set(next);
    this.changed.set(next.some((item, i) => item.id !== this.data.items[i].id));
  }
}
