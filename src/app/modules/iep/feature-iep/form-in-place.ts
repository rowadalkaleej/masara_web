import { ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';

/**
 * The form that stands open in a part of the page, and the focus: it goes into the form when that opens, and back to the
 * part when it closes. The form is in an element with the class `form`. Create it in an injection context.
 */
export class FormInPlace<K extends string> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly form = signal<K | null>(null);
  /** What was opened. Whether it may still be sent is for the part to say. */
  readonly opened = this.form.asReadonly();

  /** @param focusPart The button that opened the form is new after it closes, so the part itself takes the focus. */
  constructor(private readonly focusPart: () => void) {}

  open(form: K): void {
    this.form.set(form);
    this.afterRender(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>('.form :is(input, textarea, [role=combobox])')
        ?.focus(),
    );
  }

  close(): void {
    this.form.set(null);
    this.afterRender(this.focusPart);
  }

  private afterRender(then: () => void): void {
    afterNextRender(then, { injector: this.injector });
  }
}
