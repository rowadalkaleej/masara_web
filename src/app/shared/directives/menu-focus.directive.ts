import { DOCUMENT, Directive, Injector, afterNextRender, inject } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';

/**
 * Keeps the focus of a menu that is closed before it was drawn. Material then still gives the focus to its first entry, which goes away
 * with it. The button gets it back. ESLint asks for this directive wherever a component has a `MatMenuTrigger`.
 */
@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector -- it belongs to every button that opens a menu
  selector: '[matMenuTriggerFor]',
  host: { '(menuClosed)': 'closed()' },
})
export class MenuFocusDirective {
  private readonly trigger = inject(MatMenuTrigger);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected closed(): void {
    const isInner = this.trigger.triggersSubmenu();
    const giveBack = () => {
      const { activeElement: active, body } = this.document;
      const menu = active?.closest('[role=menu]');
      // The menus inside this one have closed with it.
      const isLost = isInner
        ? menu?.id === this.trigger.menu!.panelId
        : !!menu || !active || active === body;
      if (isLost && !this.trigger.menuOpen) this.trigger.focus();
    };
    // A menu inside another gives the focus to its entry there. When both close, the outer one looks after that, and its button gets it.
    afterNextRender(
      { [isInner ? 'mixedReadWrite' : 'read']: giveBack },
      { injector: this.injector },
    );
  }
}
