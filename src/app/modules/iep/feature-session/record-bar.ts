import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { SessionRecordStore } from '../data-access/session-record.store';

/** In reach of the thumb while a session is recorded: whether all is saved, the last tap to take back, and the way to the end. */
@Component({
  selector: 'app-record-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatTooltip, TranslocoPipe],
  template: `
    <div class="state">
      <span class="saved" [class.failing]="problem()">
        <mat-icon class="masara-icon-sm" [svgIcon]="icon()" aria-hidden="true" />
        {{ 'iep.record.saveStates.' + state() | transloco }}
      </span>
      @if (problem(); as key) {
        <span>{{ key | transloco }}</span>
      }
      @if (store.conflict()) {
        <button matButton type="button" (click)="toConflict.emit()">
          {{ 'iep.record.conflict.show' | transloco }}
        </button>
      } @else if (store.failing()) {
        <button matButton type="button" [disabled]="store.saving()" (click)="store.tryNow()">
          {{ 'iep.record.saveNow' | transloco }}
        </button>
      }
    </div>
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
        {{
          (store.session()?.status === 'Incomplete'
            ? 'iep.record.finish.missingTitle'
            : 'iep.record.finish.title'
          ) | transloco
        }}
      </button>
    </div>
  `,
  styles: `
    :host {
      position: sticky;
      inset-block-end: 0;
      z-index: 2;
      display: grid;
      gap: 8px;
      margin-block-start: 16px;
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
    .saved {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--color-text-muted);
    }
    .saved.failing {
      font-weight: 700;
      color: var(--color-text);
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
  protected readonly store = inject(SessionRecordStore);

  readonly undo = output<void>();
  readonly finish = output<void>();
  readonly toConflict = output<void>();

  /** Why it does not go on by itself in a moment. */
  protected readonly problem = computed(() => {
    if (this.store.conflict()) return 'iep.record.conflict.title';
    return this.store.refusal() ?? (this.store.failing() ? 'iep.record.triesAgain' : null);
  });
  protected readonly state = computed(() => {
    if (this.store.saving()) return 'saving';
    return this.store.isUnsaved() || this.problem() ? 'notSaved' : 'saved';
  });
  protected readonly icon = computed(() => {
    if (this.problem()) return 'cloud_off';
    return this.state() === 'saved' ? 'cloud_done' : 'sync';
  });
}
