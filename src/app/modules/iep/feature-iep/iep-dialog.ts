import { ComponentType } from '@angular/cdk/portal';
import { DestroyRef, Injector, inject } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { HasUnsavedChanges } from '@shared';

/** The size of the dialogs that add something to the IEP. */
export const IEP_DIALOG = { width: '56rem', maxWidth: 'calc(100vw - 32px)' } as const;

/**
 * The dialog of a part of the page. It gets the store of the page, counts as unsaved with the part, and goes with it. Create
 * it in an injection context.
 */
export class PartDialog<C extends HasUnsavedChanges, D> implements HasUnsavedChanges {
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private opened?: MatDialogRef<C>;

  constructor(private readonly component: ComponentType<C>) {
    inject(DestroyRef).onDestroy(() => this.opened?.close());
  }

  open(data: D): void {
    const opened = this.dialog.open<C, D>(this.component, {
      ...IEP_DIALOG,
      injector: this.injector,
      // The guard of the page asks first when something is not saved in it.
      closeOnNavigation: false,
      data,
    });
    this.opened = opened;
    opened.afterClosed().subscribe(() => (this.opened = undefined));
  }

  hasUnsavedChanges(): boolean {
    return !!this.opened?.componentInstance?.hasUnsavedChanges();
  }
}
