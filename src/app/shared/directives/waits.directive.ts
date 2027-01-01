import {
  DestroyRef,
  Directive,
  ElementRef,
  OnChanges,
  Renderer2,
  booleanAttribute,
  effect,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoService } from '@jsverse/transloco';

/**
 * A button that does nothing while its request is sent, or while what it works on is read again, and says so in a tooltip. It
 * keeps the focus, which a plain `disabled` would lose. So the focus is still there when the request fails, and when a dialog gives
 * it back to the button that opened it: `<button matButton type="submit" [appWaits]="saving()">`
 *
 * Beside it `[disabled]` keeps its meaning, as for somebody who may not change the row.
 */
@Directive({ selector: 'button[appWaits]', hostDirectives: [MatTooltip] })
export class WaitsDirective implements OnChanges {
  /** Null for a button that is not Material's. */
  private readonly button =
    inject(MatButton, { self: true, optional: true }) ??
    inject(MatIconButton, { self: true, optional: true });
  private readonly host = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  readonly appWaits = input.required<boolean>();
  readonly disabled = input(false, { transform: booleanAttribute });

  constructor() {
    const tooltip = inject(MatTooltip, { self: true });
    // Before the first message: for its long press the tooltip stops the page from scrolling when a swipe starts on the button.
    tooltip.touchGestures = 'off';
    const loading = toSignal(inject(TranslocoService).selectTranslate<string>('common.loading'));
    effect(() => {
      tooltip.message = this.appWaits() ? (loading() ?? '') : '';
    });

    // Material passes on the click of such a button. This listener comes before those of the template, also for a click on the icon.
    const swallow = (event: Event) => {
      if (!this.appWaits()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    inject(DestroyRef).onDestroy(
      this.renderer.listen(this.host, 'click', swallow, { capture: true }),
    );
  }

  /** Not in an effect: the button must know before its attributes are written. */
  ngOnChanges(): void {
    const [waits, isDisabled] = [this.appWaits(), this.disabled()];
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
