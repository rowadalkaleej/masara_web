import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { RecordEditing } from '../data-access/record-editing';

/** In reach of the thumb below the board: how the record stands, which goes in it, the last tap to take back, and the way to the end. */
@Component({
  selector: 'app-record-bar',
  host: { class: 'in-reach' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatTooltip, TranslocoPipe],
  template: `
    <div class="state"><ng-content /></div>
    <div class="actions">
      <button
        matButton="outlined"
        type="button"
        disabledInteractive
        [disabled]="!store.canUndo()"
        [matTooltip]="store.canUndo() ? '' : ('iep.record.nothingToUndo' | transloco)"
        (click)="store.canUndo() && undo.emit()"
      >
        <mat-icon svgIcon="undo" aria-hidden="true" />
        {{ 'iep.record.undo' | transloco }}
      </button>
      <button class="finish" matButton="filled" type="button" (click)="finish.emit()">
        {{ finishKey() | transloco }}
      </button>
    </div>
  `,
  styles: `
    /* It stands at the end of the screen, not above the end of the page. */
    :host {
      position: sticky;
      inset-block-end: 0;
      z-index: 2;
      display: grid;
      gap: 8px;
      margin-block: 16px calc(-1 * var(--page-pad-block-end, 0px));
      margin-inline: calc(-1 * var(--page-pad-inline, 0px));
      padding: 8px var(--page-pad-inline, 12px) max(8px, env(safe-area-inset-bottom));
      border-block-start: 1px solid var(--color-border);
      background: var(--color-surface);
    }
    .state {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 12px;
      font-size: 13px;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .finish {
      flex: 1 1 auto;
    }
    @media (min-width: 760px) {
      .finish {
        flex: 0 1 20rem;
      }
    }
  `,
})
export class RecordBar {
  protected readonly store = inject(RecordEditing);

  /** The text of the button to the end. */
  readonly finishKey = input.required<string>();
  readonly undo = output<void>();
  readonly finish = output<void>();
}
