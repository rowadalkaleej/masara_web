import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Around a table: on a phone it moves sideways in its own place, also with the keyboard. On paper it has the whole sheet. */
@Component({
  selector: 'app-wide-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <div role="region" tabindex="0" [attr.aria-label]="name()"><ng-content /></div> `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    div {
      overflow-x: auto;
    }
    @media print {
      div {
        overflow: visible;
      }
    }
  `,
})
export class WideTable {
  readonly name = input.required<string>();
}
