import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, Loaded } from '@shared';
import { OfferedAccommodation } from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { AccommodationForm } from './accommodation-form';
import { AddFromOffer, Ticked } from './add-from-offer';
import { entryWords } from './offer-search';
import { OfferTicklist } from './offer-ticklist';

export interface AddAccommodationsData {
  /** They are suggested, for a Supervisor to decide on. Otherwise they are added. */
  suggests: boolean;
}

/** Adds accommodations to the IEP, or suggests them. */
@Component({
  selector: 'app-add-accommodations-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AccommodationForm, AddFromOffer, OfferTicklist],
  template: `
    <app-add-from-offer
      #steps
      [textKey]="texts"
      offerKey="iep.accommodations.offer"
      [offer]="byAge"
      [wordsOf]="wordsOf"
      [mayAdd]="mayAdd()"
    >
      <ng-template #list let-entries>
        <app-offer-ticklist
          textKey="iep.accommodations.offer"
          [entries]="entries"
          [ticked]="steps.ticked()"
          [onTheIep]="onTheIep()"
          [onlyOnce]="true"
          (toggled)="toggle($event.entry, $event.checked)"
        >
          <ng-template let-a>
            <p class="muted">{{ 'iep.accommodations.types.' + a.type | transloco }}</p>
          </ng-template>
        </app-offer-ticklist>
      </ng-template>
      <ng-template #form let-step>
        <p class="muted step">{{ 'iep.accommodations.types.' + step.entry.type | transloco }}</p>
        <app-accommodation-form
          [entry]="step.entry"
          [suggests]="data.suggests"
          cancelKey="iep.accommodations.offer.skip"
          [submitKey]="texts + '.send'"
          (closed)="steps.next()"
          (saved)="steps.next()"
        />
      </ng-template>
    </app-add-from-offer>
  `,
  styles: `
    :host {
      display: contents;
    }
    p {
      margin: 0;
    }
    .step {
      margin-block-end: 16px;
    }
  `,
})
export class AddAccommodationsDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly store = inject(IepStore);
  protected readonly data = inject<AddAccommodationsData>(MAT_DIALOG_DATA);
  private readonly steps =
    viewChild.required<AddFromOffer<OfferedAccommodation, Ticked<OfferedAccommodation>>>(
      AddFromOffer,
    );

  private readonly iepId = this.store.iep()!.id;
  protected readonly texts = this.data.suggests
    ? 'iep.accommodations.suggest'
    : 'iep.accommodations.add';
  protected readonly wordsOf = entryWords;
  protected readonly byAge = Loaded.following(() => this.api.accommodationOffer(this.iepId)).map(
    (o) => ({ fitting: o.accommodations, others: o.otherAges }),
  );
  protected readonly onTheIep = computed(
    () => new Set(this.store.iep()?.accommodations.items.map((a) => a.accommodation.id)),
  );
  protected readonly mayAdd = computed(() => {
    const iep = this.store.iep();
    return !!iep && (this.data.suggests ? iep.accommodations.canSuggest : iep.canEdit);
  });

  hasUnsavedChanges(): boolean {
    return this.steps().hasUnsavedChanges();
  }

  protected toggle(entry: OfferedAccommodation, checked: boolean): void {
    if (checked) this.steps().tick({ entry });
    else this.steps().untick(entry);
  }
}
