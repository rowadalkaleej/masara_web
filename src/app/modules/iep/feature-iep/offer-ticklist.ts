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
import { LocalNamePipe, Tag } from '@shared';
import { OfferedEntry } from '../data-access/accommodation-models';

/** Why an entry of the catalog is offered: what it is linked to, and for which ages it is. */
@Component({
  selector: 'app-offered-marks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, Tag],
  template: `
    @if (entry().isLinked) {
      <app-tag tone="success">{{ linkedKey() | transloco }}</app-tag>
    }
    @for (r of entry().ageRanges; track r.id) {
      <app-tag tone="primary">{{ r | localName }}</app-tag>
    } @empty {
      <app-tag>{{ 'iep.offer.allAges' | transloco }}</app-tag>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
    }
  `,
})
export class OfferedMarks {
  readonly entry = input.required<OfferedEntry>();
  /** The text about what it is linked to. */
  readonly linkedKey = input.required<string>();
}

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

/** Entries of the catalog to tick. What else there is to say or to ask about each is for the `ng-template` in it. */
@Component({
  selector: 'app-offer-ticklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, LocalNamePipe, MatCheckbox, OfferedMarks],
  template: `
    <ul>
      @for (e of entries(); track e.id) {
        @let isOnTheIep = onTheIep().has(e.id);
        <li class="offered">
          <mat-checkbox
            [checked]="ticked().has(e.id)"
            [disabled]="isOnTheIep && onlyOnce()"
            (change)="toggled.emit({ entry: e, checked: $event.checked })"
            >{{ e | localName }}</mat-checkbox
          >
          <div class="about">
            <app-offered-marks [entry]="e" [linkedKey]="textKey() + '.linked'" />
            @if (isOnTheIep) {
              <p class="muted">{{ textKey() + '.onTheIep' | transloco }}</p>
            }
            <ng-container *ngTemplateOutlet="details(); context: { $implicit: e }" />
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
export class OfferTicklist<T extends OfferedEntry> {
  readonly entries = input.required<readonly T[]>();
  /** By the id of the entry. */
  readonly ticked = input.required<ReadonlyMap<string, unknown>>();
  /** The entries that the IEP has. */
  readonly onTheIep = input.required<ReadonlySet<string>>();
  /** The IEP has an entry once: one that is on it is not ticked. */
  readonly onlyOnce = input(false);
  /** Where the texts about what is offered are. */
  readonly textKey = input.required<string>();
  readonly toggled = output<{ entry: T; checked: boolean }>();

  protected readonly details = contentChild.required<TemplateRef<{ $implicit: T }>>(TemplateRef);
}
