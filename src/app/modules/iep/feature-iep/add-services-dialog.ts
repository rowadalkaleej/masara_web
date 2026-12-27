import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, Loaded } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { AddFromOffer } from './add-from-offer';
import { entryWords } from './offer-search';
import { ServiceTicklist, TickedService } from './service-ticklist';
import { SessionServiceForm } from './session-service-form';
import { SupportServiceForm } from './support-service-form';

export interface AddServicesData {
  /** Support services are suggested, for a Supervisor to decide on. Otherwise services are added. */
  suggests: boolean;
  /** Who is going to give a session service. */
  providerId: string | null;
}

/** Adds services to the IEP, or suggests support services. */
@Component({
  selector: 'app-add-services-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AddFromOffer, ServiceTicklist, SessionServiceForm, SupportServiceForm],
  template: `
    <app-add-from-offer
      #steps
      [textKey]="texts"
      offerKey="iep.services.offer"
      [offer]="byAge"
      [wordsOf]="wordsOf"
      [isReady]="hasType"
      [mayAdd]="mayAdd()"
    >
      <ng-template #list let-services>
        <app-service-ticklist
          [services]="services"
          [ticked]="steps.ticked()"
          [onTheIep]="onTheIep()"
          [startsAs]="data.suggests ? 'support' : data.providerId ? 'session' : null"
          [asksType]="!data.suggests"
          (changed)="steps.tick($event)"
          (unticked)="steps.untick($event)"
        />
      </ng-template>
      <ng-template #form let-step>
        <p class="muted">{{ 'iep.services.types.' + step.type | transloco }}</p>
        @if (step.type === 'session') {
          <app-session-service-form
            [entry]="step.entry"
            [members]="store.iep()?.careTeam ?? []"
            [providerId]="data.providerId"
            cancelKey="iep.services.offer.skip"
            submitKey="iep.services.add.send"
            (closed)="steps.next()"
            (saved)="steps.next()"
          />
        } @else {
          <app-support-service-form
            [entry]="step.entry"
            [suggests]="data.suggests"
            cancelKey="iep.services.offer.skip"
            [submitKey]="texts + '.send'"
            (closed)="steps.next()"
            (saved)="steps.next()"
          />
        }
      </ng-template>
    </app-add-from-offer>
  `,
  styles: `
    :host {
      display: contents;
    }
    p {
      margin: 0 0 16px;
    }
  `,
})
export class AddServicesDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly data = inject<AddServicesData>(MAT_DIALOG_DATA);
  protected readonly store = inject(IepStore);
  private readonly steps = viewChild.required(AddFromOffer);

  private readonly iepId = this.store.iep()!.id;
  protected readonly texts = this.data.suggests ? 'iep.services.suggest' : 'iep.services.add';
  protected readonly wordsOf = entryWords;
  protected readonly byAge = Loaded.following(() => this.api.serviceOffer(this.iepId)).map((o) => ({
    fitting: o.services,
    others: o.otherAges,
  }));
  protected readonly onTheIep = computed(() => {
    const services = this.store.iep()?.services;
    return new Set(
      [...(services?.sessionServices ?? []), ...(services?.supportServices ?? [])].map(
        (s) => s.service.id,
      ),
    );
  });
  protected readonly mayAdd = computed(() => {
    const iep = this.store.iep();
    return !!iep && (this.data.suggests ? iep.services.canSuggest : iep.canEdit);
  });

  protected readonly hasType = ({ type }: TickedService): boolean => !!type;

  hasUnsavedChanges(): boolean {
    return this.steps().hasUnsavedChanges();
  }
}
