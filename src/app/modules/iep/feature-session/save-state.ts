import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective, focusAfterRemoval } from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';

/** Whether all is saved while a session is recorded, and what there is to do when it is not. */
@Component({
  selector: 'app-save-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, TranslocoPipe, WaitsDirective],
  template: `
    <span class="saved" tabindex="-1" data-after-removal="title" [class.failing]="problem()">
      <mat-icon class="masara-icon-sm" [svgIcon]="icon()" aria-hidden="true" />
      {{ 'iep.record.saveStates.' + state() | transloco }}
    </span>
    @if (problem(); as key) {
      <span>{{ key | transloco }}</span>
    }
    @if (store.conflict()) {
      <button matButton type="button" data-after-removal="add" (click)="toConflict.emit()">
        {{ 'iep.record.conflict.show' | transloco }}
      </button>
    } @else if (store.failing()) {
      <button
        matButton
        type="button"
        data-removes
        [appWaits]="store.saving()"
        (click)="store.tryNow()"
      >
        {{ 'iep.record.saveNow' | transloco }}
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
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
  `,
})
export class SaveState {
  protected readonly store = inject(SessionRecordStore);

  readonly toConflict = output<void>();

  constructor() {
    focusAfterRemoval(() => [this.store.failing(), this.store.conflict()]);
  }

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
