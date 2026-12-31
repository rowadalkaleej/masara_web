import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { SessionChangeStore } from '../data-access/session-change.store';
import { textControl } from '../feature-iep/controls';
import { WrittenField } from '../feature-iep/section-form';
import { IEP_STYLES } from '../ui/iep-ui';
import { RecordDifferences, beforeAndAfter } from './record-differences';
import { RecordFields } from './record-fields';
import { LooseNotes, MissingParts } from './record-gaps';

/**
 * The end of a change of a Complete session: the held date, the minutes and the notes, what differs from what counts now, what is
 * missing, and the reason. Who may not change the session at once sends it to a Supervisor.
 */
@Component({
  selector: 'app-change-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LooseNotes,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MissingParts,
    RecordDifferences,
    RecordFields,
    TranslocoPipe,
    WrittenField,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">{{ key() + 'title' | transloco }}</h2>
    <mat-dialog-content>
      <div [attr.inert]="store.step() ? '' : null">
        <app-record-fields />
        <section class="differs" aria-labelledby="differs-title">
          <h3 id="differs-title">{{ 'iep.record.change.differs' | transloco }}</h3>
          @if (store.count()) {
            <app-record-differences
              [page]="store.record()"
              [other]="store.before()"
              [board]="store.board()"
              [sides]="sides()"
              [withLoose]="false"
            />
          } @else {
            <p id="nothing-differs">{{ 'iep.record.change.nothing' | transloco }}</p>
          }
          <app-loose-notes />
        </section>
        <app-missing-parts hintKey="iep.record.change.missingHint" />
        <app-written-field
          [label]="'iep.record.change.reason' | transloco"
          inputId="change-reason"
          [control]="reason"
          [max]="max"
          [required]="true"
        />
      </div>
      @if (store.isProposal()) {
        <p class="counts">{{ 'iep.record.change.oldCounts' | transloco }}</p>
      }
      @if (store.stepError(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="!!store.step()">
        {{ 'iep.record.finish.back' | transloco }}
      </button>
      <button
        matButton="filled"
        type="button"
        [disabled]="!store.count() || !!store.missing().length"
        [appWaits]="!!store.step()"
        [attr.aria-describedby]="store.count() ? null : 'nothing-differs'"
        (click)="send()"
      >
        {{ key() + 'send' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        --mat-button-filled-container-height: 48px;
        --mat-button-text-container-height: 48px;
      }
      p {
        margin: 4px 0;
      }
      .differs {
        margin-block-start: 16px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      app-written-field {
        margin-block-start: 12px;
      }
      .counts {
        margin-block-start: 12px;
        font-weight: 500;
      }
      .alert {
        margin: 8px 0 0;
      }
      mat-dialog-actions {
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class ChangeSheet implements HasUnsavedChanges {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ref = inject<MatDialogRef<ChangeSheet>>(MatDialogRef);
  private readonly notifications = inject(NotificationService);
  protected readonly store = inject(SessionChangeStore);
  private readonly fields = viewChild(RecordFields);

  protected readonly max = NOTE_MAX;
  protected readonly reason = textControl(NOTE_MAX);
  /** What the keys of the texts of the two kinds begin with. */
  protected readonly key = computed(
    () => `iep.record.change.${this.store.isProposal() ? 'propose' : 'change'}.`,
  );
  protected readonly sides = computed(() =>
    beforeAndAfter(this.store.before(), this.store.record()),
  );

  constructor() {
    this.reason.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((reason) => this.store.reason.set(reason));
    // A value that was refused is only in its field.
    effect((onCleanup) => {
      const form = this.fields()?.form;
      const watch = form?.statusChanges.subscribe(() => (this.ref.disableClose = form.invalid));
      onCleanup(() => watch?.unsubscribe());
    });
    this.reason.setValue(this.store.reason());
    // It was sent, or the page says why that is no longer possible.
    effect(() => {
      if (!this.store.isOpen()) this.ref.close();
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.fields()?.form.invalid;
  }

  protected async send(): Promise<void> {
    this.reason.markAsTouched();
    if (!this.fields()?.isFilledIn()) return;
    if (this.reason.invalid) {
      this.host.nativeElement.querySelector<HTMLElement>('#change-reason')?.focus();
      return;
    }
    const saidKey = `${this.key()}done`;
    if (await this.store.send()) this.notifications.success(saidKey);
  }
}
