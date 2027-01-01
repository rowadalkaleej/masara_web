import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
  output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, Tag, TextLangDirective } from '@shared';
import { OfferedEntry } from '../data-access/accommodation-models';
import { Ticklist } from './ticklist';

/** Why an entry of the catalog is offered: what it is linked to, and for which ages it is. */
@Component({
  selector: 'app-offered-marks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, Tag, TextLangDirective],
  template: `
    @if (entry().isLinked) {
      <app-tag tone="success">{{ linkedKey() | transloco }}</app-tag>
    }
    @for (r of entry().ageRanges; track r.id) {
      <app-tag tone="information"
        ><bdi>{{ r | localName }}</bdi></app-tag
      >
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

/** Entries of the catalog to tick. What else there is to say or to ask about each is for the `ng-template` in it. */
@Component({
  selector: 'app-offer-ticklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, LocalNamePipe, OfferedMarks, Ticklist, TextLangDirective],
  template: `
    <app-ticklist
      [items]="entries()"
      [ticked]="ticked()"
      [onTheIep]="onTheIep()"
      [onlyOnce]="onlyOnce()"
      [onTheIepKey]="textKey() + '.onTheIep'"
      (toggled)="toggled.emit($event)"
    >
      <ng-template #name let-e
        ><bdi>{{ e | localName }}</bdi></ng-template
      >
      <ng-template #about let-e>
        <app-offered-marks [entry]="e" [linkedKey]="textKey() + '.linked'" />
        <ng-container *ngTemplateOutlet="details(); context: { $implicit: e }" />
      </ng-template>
    </app-ticklist>
  `,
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
