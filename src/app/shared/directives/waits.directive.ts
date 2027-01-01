import { addAriaReferencedId, removeAriaReferencedId } from '@angular/cdk/a11y';
import {
  DestroyRef,
  Directive,
  ElementRef,
  OnChanges,
  Renderer2,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatMenuItem } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoService } from '@jsverse/transloco';
import { of, switchMap } from 'rxjs';

/**
 * A button that does nothing while its request is sent, or while what it works on is read again, and says so in a tooltip. It
 * keeps the focus, which a plain `disabled` would lose. So the focus is still there when the request fails, and when a dialog gives
 * it back to the button that opened it: `<button matButton type="submit" [appWaits]="saving()">`
 *
 * With `[notNow]` the same holds for one that has nothing to do until something changes, as "Save" has after a success. It is
 * the key of the text that says why: `[notNow]="form.pristine && 'common.nothingToSave'"`
 * Where the reason stands beside the button, it is the id of that text, with "#": `[notNow]="!file() && '#load-status'"`. A
 * screen reader then reads that text with the button, and it is shown only there.
 *
 * An entry of a menu has it in the same way: the arrows and its first letter reach it, and a press leaves the menu open.
 *
 * Beside them `[disabled]` keeps its meaning, as for somebody who may not change the row.
 */
@Directive({ selector: 'button[appWaits]', hostDirectives: [MatTooltip] })
export class WaitsDirective implements OnChanges {
  /** Null for a button that is not Material's. */
  private readonly button =
    inject(MatButton, { self: true, optional: true }) ??
    inject(MatIconButton, { self: true, optional: true }) ??
    inject(MatMenuItem, { self: true, optional: true });
  private readonly host = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  readonly appWaits = input.required<boolean>();
  readonly notNow = input<string | false>(false);
  readonly disabled = input(false, { transform: booleanAttribute });

  constructor() {
    const tooltip = inject(MatTooltip, { self: true });
    // Before the first message: for its long press the tooltip stops the page from scrolling when a swipe starts on the button.
    tooltip.touchGestures = 'off';
    const transloco = inject(TranslocoService);
    const textOf = (key: string | false) =>
      key ? transloco.selectTranslate<string>(key) : of(undefined);
    const loading = toSignal(textOf('common.loading'));
    const beside = computed(() => {
      const reason = this.notNow();
      return reason && reason.startsWith('#') ? reason.slice(1) : null;
    });
    const key = computed(() => (beside() ? false : this.notNow()));
    const reason = toSignal(toObservable(key).pipe(switchMap(textOf)));
    effect(() => {
      tooltip.message = (this.appWaits() ? loading() : reason()) ?? '';
    });
    effect((onCleanup) => {
      const id = this.appWaits() ? null : beside();
      if (!id) return;
      addAriaReferencedId(this.host, 'aria-describedby', id);
      onCleanup(() => removeAriaReferencedId(this.host, 'aria-describedby', id));
    });

    // Material passes on the click of such a button. This listener comes before those of the template, also for a click on the icon.
    const swallow = (event: Event) => {
      if (!this.appWaits() && !this.notNow()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // A finger cannot point at it to read why.
      if (!this.appWaits()) tooltip.show();
    };
    inject(DestroyRef).onDestroy(
      this.renderer.listen(this.host, 'click', swallow, { capture: true }),
    );
  }

  /** Not in an effect: the button must know before its attributes are written. */
  ngOnChanges(): void {
    const [waits, isDisabled] = [this.appWaits() || !!this.notNow(), this.disabled()];
    if (this.button) {
      this.button.disabled = waits || isDisabled;
      this.button.disabledInteractive = !isDisabled;
      return;
    }
    this.renderer.setProperty(this.host, 'disabled', isDisabled);
    if (waits && !isDisabled) this.renderer.setAttribute(this.host, 'aria-disabled', 'true');
    else this.renderer.removeAttribute(this.host, 'aria-disabled');
  }
}
