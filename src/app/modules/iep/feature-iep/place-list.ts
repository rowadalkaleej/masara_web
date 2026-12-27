import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IepText } from '../data-access/models';
import { IepTextPipe, leadTo } from '../ui/iep-ui';

/** Something to put right, and the id of the place on the page where that is done. */
export interface Place {
  id: string;
  textKey: string;
  /** What the sentence is about, in the words of a person or of the catalog. */
  name?: IepText | null;
}

/** Sentences that each lead to a place on the page. */
@Component({
  selector: 'app-place-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IepTextPipe],
  template: `
    <ul>
      @for (place of places(); track $index) {
        <li>
          <button type="button" class="link-button" (click)="lead.emit(place.id)">
            {{ place.textKey | transloco }}
            @if (place.name | iepText; as name) {
              <bdi>{{ name }}</bdi>
            }
          </button>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      gap: 8px;
      margin: 0;
      padding-inline-start: 20px;
    }
    .link-button {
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
