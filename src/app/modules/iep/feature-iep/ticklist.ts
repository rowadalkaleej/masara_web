import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
  output,
} from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';

/** A list of what is offered, each in an element with the class `offered`. */
export const OFFERED_STYLES = `
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .offered {
    padding-block: 12px;
    border-block-end: 1px solid var(--color-border);
    overflow-wrap: anywhere;
  }
`;

/**
 * Things to tick, each with a `#name` beside its box and what else there is to say or to ask `#about` it below. Those that the IEP
 * has already say so.
 */
@Component({
  selector: 'app-ticklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, MatCheckbox],
  template: `
    <ul>
      @for (item of items(); track item.id) {
        @let isOnTheIep = onTheIep().has(item.id);
        <li class="offered">
          <mat-checkbox
            [checked]="ticked().has(item.id)"
            [disabled]="isOnTheIep && onlyOnce()"
            (change)="toggled.emit({ entry: item, checked: $event.checked })"
            ><ng-container *ngTemplateOutlet="name(); context: { $implicit: item }"
          /></mat-checkbox>
          <div class="about">
            @if (isOnTheIep) {
              <p class="muted">{{ onTheIepKey() | transloco }}</p>
            }
            <ng-container *ngTemplateOutlet="about(); context: { $implicit: item }" />
          </div>
        </li>
      }
    </ul>
  `,
  styles: [
    OFFERED_STYLES,
    `
      /* Under the text of the checkbox. */
      .about {
        display: grid;
        gap: 8px;
        padding-inline-start: 40px;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class Ticklist<T extends { id: string }> {
  readonly items = input.required<readonly T[]>();
  /** By id. */
  readonly ticked = input.required<Pick<ReadonlySet<string>, 'has'>>();
  readonly onTheIep = input.required<Pick<ReadonlySet<string>, 'has'>>();
  /** One that is on the IEP cannot be ticked again. */
  readonly onlyOnce = input(false);
  /** The text about one that is on the IEP. */
  readonly onTheIepKey = input.required<string>();
  readonly toggled = output<{ entry: T; checked: boolean }>();

  protected readonly name = contentChild.required<TemplateRef<{ $implicit: T }>>('name');
  protected readonly about = contentChild.required<TemplateRef<{ $implicit: T }>>('about');
}
