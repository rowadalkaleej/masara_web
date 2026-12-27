import { ComponentType } from '@angular/cdk/portal';
import { DestroyRef, Injector, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { HasUnsavedChanges } from '@shared';

/** The size of the dialogs that add something to the IEP. */
export const IEP_DIALOG = { width: '56rem', maxWidth: 'calc(100vw - 32px)' } as const;

/**
 * Once something was typed or chosen, only the buttons close the dialog: a click beside it or the Escape key would lose it.
 * Call it in an injection context.
 */
export function closesByButtonOnly(ref: MatDialogRef<unknown>, typed: AbstractControl): void {
  typed.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => (ref.disableClose = typed.dirty));
}

/**
 * The dialog of a part of the page. It gets the store of the page, counts as unsaved with the part, and goes with it. Create
 * it in an injection context.
 */
export class PartDialog<C extends HasUnsavedChanges, D, R = unknown> implements HasUnsavedChanges {
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private opened?: MatDialogRef<C, R>;

  constructor(
    private readonly component: ComponentType<C>,
    private readonly size: Pick<MatDialogConfig, 'width' | 'maxWidth'> = IEP_DIALOG,
  ) {
    inject(DestroyRef).onDestroy(() => this.opened?.close());
  }

  /** @param closed Gets what the dialog was closed with, once the focus is back on the page. */
  open(data: D, closed?: (result: R | undefined) => void): void {
    const opened = this.dialog.open<C, D, R>(this.component, {
      ...this.size,
      injector: this.injector,
      // The guard of the page asks first when something is not saved in it.
      closeOnNavigation: false,
      data,
    });
    this.opened = opened;
    opened.afterClosed().subscribe((result) => {
      this.opened = undefined;
      closed?.(result);
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.opened?.componentInstance?.hasUnsavedChanges();
  }
}
