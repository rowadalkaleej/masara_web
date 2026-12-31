import {
  DestroyRef,
  Directive,
  ElementRef,
  OnChanges,
  Renderer2,
  effect,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoService } from '@jsverse/transloco';

/**
 * A Material button that does nothing while what it works on is read again, and says so in a tooltip. It keeps the focus, which a plain
 * `disabled` would lose, as a dialog gives it back to the button that opened it: `<button matButton [appWaits]="list.loading()" (click)="edit(row)">`
 */
@Directive({ selector: 'button[appWaits]', hostDirectives: [MatTooltip] })
export class WaitsDirective implements OnChanges {
  private readonly button =
    inject(MatButton, { self: true, optional: true }) ?? inject(MatIconButton, { self: true });

  readonly appWaits = input.required<boolean>();

  constructor() {
    const tooltip = inject(MatTooltip, { self: true });
    const loading = toSignal(inject(TranslocoService).selectTranslate<string>('common.loading'));
    effect(() => {
      tooltip.message = this.appWaits() ? (loading() ?? '') : '';
    });

    this.button.disabledInteractive = true;
    // Material passes on the click of such a button. This listener comes before those of the template, also for a click on the icon.
    const swallow = (event: Event) => {
      if (!this.appWaits()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(
      inject(Renderer2).listen(host, 'click', swallow, { capture: true }),
    );
  }

  /** Not in an effect: the button must know before its attributes are written. */
  ngOnChanges(): void {
    this.button.disabled = this.appWaits();
  }
}
