import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { IepText } from '../data-access/models';
import { IepIsolatedPipe, IepTextPipe, leadTo } from '../ui/iep-ui';

/** Something to put right, and the id of the place on the page where that is done. */
export interface Place {
  /** Null when nothing on this page leads further: then it is only said. */
  id: string | null;
  /** Where it is done, when that is on another screen. */
  route?: readonly unknown[];
  textKey: string;
  /** What the sentence is about, in the words of a person or of the catalog: its `{{name}}`. */
  name?: IepText | null;
  /** The number of the session that it is about: its `{{number}}`. */
  number?: number;
}

/** Sentences that each lead to a place on the page, or to another screen. */
@Component({
  selector: 'app-place-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, TranslocoPipe, IepIsolatedPipe, IepTextPipe],
  template: `
    <ul>
      @for (place of places(); track $index) {
        <li>
          @if (place.route) {
            <a [routerLink]="place.route">
              <ng-container *ngTemplateOutlet="sentence; context: { $implicit: place }" />
            </a>
          } @else if (place.id) {
            <button type="button" class="link-button" (click)="lead.emit(place.id)">
              <ng-container *ngTemplateOutlet="sentence; context: { $implicit: place }" />
            </button>
          } @else {
            <ng-container *ngTemplateOutlet="sentence; context: { $implicit: place }" />
          }
        </li>
      }
    </ul>
    <ng-template #sentence let-place>
      {{
        place.textKey
          | transloco: { name: (place.name | iepText | iepIsolated), number: place.number }
      }}
    </ng-template>
  `,
  styles: `
    ul {
      display: grid;
      gap: 8px;
      margin: 0;
      padding-inline-start: 24px;
      overflow-wrap: anywhere;
    }
    .link-button {
      /* The bullet stands beside the first line of a long text. */
      vertical-align: top;
      text-align: start;
      overflow-wrap: anywhere;
    }
  `,
})
export class PlaceList {
  readonly places = input.required<readonly Place[]>();
  /** The id of the place to go to. */
  readonly lead = output<string>();
}

/** Leads to a place by its id. Call it in an injection context. */
export function placeLeader(): (id: string) => void {
  const document = inject(DOCUMENT);
  return (id) => leadTo(document.getElementById(id));
}
