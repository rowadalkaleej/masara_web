import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective, staysOpenWhile } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { leadTo } from '../ui/iep-ui';

/**
 * A dialog that takes one step with the whole IEP: why it was refused, what there is to know and to fill in, and the button that
 * does it. The button is held back while there is a `blockedKey`, which says why. A button with `extraAction` stands beside it.
 */
@Component({
  selector: 'app-dialog-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">{{ titleKey() | transloco }}</h2>
    <form (submit)="$event.preventDefault(); sent.emit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div #alert class="alert alert-danger" role="alert" tabindex="-1">
            {{ e | transloco }}
          </div>
        }
        <ng-content />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (blockedKey(); as why) {
          <span id="dialog-blocked">{{ why | transloco }}</span>
        }
        <ng-content select="[extraAction]" />
        <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
          {{ dismissKey() | transloco }}
        </button>
        <button
          matButton="filled"
          type="submit"
          [class.danger]="danger()"
          [disabled]="!ready() || !!blockedKey()"
          [appWaits]="store.busy()"
          [attr.aria-describedby]="blockedKey() ? 'dialog-blocked' : null"
        >
          {{ sendKey() | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    :host {
      display: contents;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
    #dialog-blocked {
      flex: 1 1 14rem;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class DialogFrame {
  private readonly injector = inject(Injector);
  protected readonly store = inject(IepStore);

  readonly titleKey = input.required<string>();
  readonly error = input.required<string | null>();
  readonly sendKey = input.required<string>();
  /** The text of the button that closes it and changes nothing. */
  readonly dismissKey = input('common.cancel');
  readonly danger = input(false);
  readonly blockedKey = input<string | null>(null);
  /** False while what it shows is still loading. */
  readonly ready = input(true);
  readonly sent = output<void>();

  private readonly alert = viewChild<ElementRef<HTMLElement>>('alert');

  constructor() {
    staysOpenWhile(() => this.store.busy());
    effect(() => {
      if (!this.error()) return;
      // The button is at the bottom, and what there is to read at the top.
      afterNextRender(() => leadTo(this.alert()?.nativeElement), { injector: this.injector });
    });
  }
}
