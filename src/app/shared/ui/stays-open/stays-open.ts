import { DestroyRef, inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';

type Reason = () => boolean;

/** Of each open dialog. */
const reasons = new WeakMap<MatDialogRef<unknown>, Set<Reason>>();

/**
 * Neither Escape nor a click outside closes the dialog while `holds` is true, as while it saves: the page behind it would not
 * learn of that. Call it in the constructor of the dialog, or of a part of it: `staysOpenWhile(() => this.saving())`
 *
 * - **`holds`** is asked at the moment of the key or the click, so it need not read signals.
 * - **Several reasons** hold the dialog together, each with its own call. One opened with `disableClose: true` always stays open.
 *   Nothing else sets `disableClose` of such a dialog: that throws.
 * - **Its buttons, `close()` and a navigation** close it as before, so the button to close needs `[appWaits]` too.
 */
export function staysOpenWhile(holds: Reason): void {
  const ref = inject<MatDialogRef<unknown>>(MatDialogRef);
  const all = reasons.get(ref) ?? new Set<Reason>(ref.disableClose ? [() => true] : []);
  if (!reasons.has(ref)) {
    reasons.set(ref, all);
    // Material reads it at each key and click. A value that is set would be one step behind what was typed or pressed.
    Object.defineProperty(ref, 'disableClose', {
      configurable: true,
      get: () => [...all].some((reason) => reason()),
    });
  }
  all.add(holds);
  inject(DestroyRef).onDestroy(() => all.delete(holds));
}

/**
 * Once something was typed or chosen, only the buttons close the dialog: a click beside it or the Escape key would lose it. Call
 * it in the constructor of the dialog.
 */
export function closesByButtonOnly(typed: AbstractControl): void {
  staysOpenWhile(() => typed.dirty);
}
