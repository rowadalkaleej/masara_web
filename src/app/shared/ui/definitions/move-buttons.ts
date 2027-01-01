import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { WaitsDirective } from '../../directives/waits.directive';

export type MoveStep = -1 | 1;

const ARROWS = [
  { step: -1, icon: 'arrow_upward', label: 'definitions.order.up', end: 'isFirst' },
  { step: 1, icon: 'arrow_downward', label: 'definitions.order.down', end: 'isLast' },
] as const;

/**
 * The two arrows of an entry in a list with an order, one for each entry. After a move the same arrow of that entry has the focus,
 * and its new place is read. At the end of the list the arrow keeps the focus and says that the entry is the first or the last:
 *
 * `<app-move-buttons [index]="i" [count]="rows().length" [name]="name" (moved)="move(i, $event)" />`
 */
@Component({
  selector: 'app-move-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconButton, MatIcon, TranslocoPipe, WaitsDirective],
  template: `
    @for (arrow of arrows; track arrow.step) {
      <button
        matIconButton
        type="button"
        [appWaits]="false"
        [notNow]="isAtEnd(arrow.step) && 'definitions.order.' + arrow.end"
        [attr.aria-label]="(arrow.label | transloco) + ' · ' + name()"
        (click)="move(arrow.step)"
      >
        <mat-icon [svgIcon]="arrow.icon" />
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class MoveButtons {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly transloco = inject(TranslocoService);

  /** The place of the entry in its list, from 0. */
  readonly index = input.required<number>();
  readonly count = input.required<number>();
  /** What the entry is called, for a screen reader. */
  readonly name = input.required<string | number>();
  /** The list has its new order once this is handled. */
  readonly moved = output<MoveStep>();

  protected readonly arrows = ARROWS;

  protected isAtEnd(step: MoveStep): boolean {
    return step < 0 ? this.index() === 0 : this.index() === this.count() - 1;
  }

  protected move(step: MoveStep): void {
    const to = this.index() + step;
    const text = this.transloco.translate<string>('definitions.order.moved', {
      ...{ name: this.name(), n: to + 1, count: this.count() },
    });
    this.moved.emit(step);
    void this.announcer.announce(text, 'assertive');
    // A row that moves on the page loses the focus. One that only gets the values of another keeps it, and is the wrong one then.
    afterNextRender(() => this.all()[to]?.querySelectorAll('button')[step < 0 ? 0 : 1].focus(), {
      injector: this.injector,
    });
  }

  /** Those of the whole list, in its order. */
  private all(): readonly Element[] {
    for (let around = this.host.parentElement; around; around = around.parentElement) {
      const all = around.querySelectorAll(this.host.localName);
      if (all.length > 1) return [...all];
    }
    return [];
  }
}
