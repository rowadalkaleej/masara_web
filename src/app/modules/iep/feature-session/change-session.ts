import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, HasUnsavedChanges } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { SessionChangeStore } from '../data-access/session-change.store';
import { PartDialog } from '../feature-iep/iep-dialog';
import { ChangeSheet } from './change-sheet';
import { RecordBar } from './record-bar';
import { SessionBoard } from './session-board';
import { ObjectivesOf, SESSION_LINE } from './session-line';
import { undoer } from './undone-text';

/** The board over a copy of a Complete session. It says that nothing is saved by itself, and leads to the sheet that sends it. */
@Component({
  selector: 'app-change-session',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon, ObjectivesOf, RecordBar, SessionBoard, TranslocoPipe],
  providers: [{ provide: RecordEditing, useExisting: SessionChangeStore }],
  template: `
    <div class="line">
      <button
        class="back"
        type="button"
        [attr.aria-label]="'iep.record.change.leave' | transloco"
        (click)="leave()"
      >
        <mat-icon svgIcon="arrow_back" aria-hidden="true" />
      </button>
      <div class="where">
        <h2 #title tabindex="-1">
          {{
            (store.isProposal()
              ? 'iep.record.change.propose.title'
              : 'iep.record.change.change.title'
            ) | transloco
          }}
        </h2>
        <p>{{ 'iep.record.change.byItself' | transloco }}</p>
        <app-objectives-of [session]="store.session()!" />
      </div>
    </div>
    <app-session-board [attr.inert]="store.isHeld() ? '' : null" />
    <app-record-bar
      finishKey="iep.record.change.next"
      (undo)="undone.emit(undo(store))"
      (finish)="openSheet()"
    >
      <span>
        @if (store.count(); as n) {
          {{ 'iep.record.change.count' | transloco: { n } }}
        } @else {
          {{ 'iep.record.change.nothing' | transloco }}
        }
      </span>
    </app-record-bar>
  `,
  styles: [
    SESSION_LINE,
    `
      :host {
        display: block;
      }
    `,
  ],
})
export class ChangeSession implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly sheet = new PartDialog<ChangeSheet, null>(ChangeSheet);
  protected readonly store = inject(SessionChangeStore);
  protected readonly undo = undoer();
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  /** What was taken back, in words. */
  readonly undone = output<string>();

  constructor() {
    afterNextRender(() => this.focus());
  }

  focus(): void {
    this.title().nativeElement.focus();
  }

  hasUnsavedChanges(): boolean {
    return this.store.isUnsent() || this.sheet.hasUnsavedChanges();
  }

  protected openSheet(): void {
    this.store.stepError.set(null);
    this.sheet.open(null);
  }

  protected async leave(): Promise<void> {
    const isSure =
      !this.hasUnsavedChanges() ||
      (await this.confirm.ask({
        titleKey: 'iep.record.change.lose.title',
        messageKey: 'iep.record.change.lose.message',
        acceptKey: 'iep.record.change.lose.accept',
        danger: true,
      }));
    if (isSure) this.store.close();
  }
}
