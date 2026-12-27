import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, Loaded, LocalNamePipe } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { OfferedService } from '../data-access/service-models';
import { OfferFinder } from './offer-finder';
import { serviceWords } from './offer-search';
import { ServiceTicklist, TickedService } from './service-ticklist';
import { SessionServiceForm } from './session-service-form';
import { SupportServiceForm } from './support-service-form';

export interface AddServicesData {
  /** Support services are suggested, for a Supervisor to decide on. Otherwise services are added. */
  suggests: boolean;
  /** Who is going to give a session service. */
  providerId: string | null;
}

/**
 * Adds services to the IEP: several are ticked together in what the catalog offers, and then filled in and saved one after
 * the other. What was saved stays when the rest is left.
 */
@Component({
  selector: 'app-add-services-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    OfferFinder,
    ServiceTicklist,
    SessionServiceForm,
    SupportServiceForm,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  template: `
    @let texts = data.suggests ? 'iep.services.suggest' : 'iep.services.add';
    <h2 mat-dialog-title>{{ texts + '.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (queue(); as steps) {
        <!-- A form for each, so that nothing of the one before is left in it. -->
        @for (step of [steps[at()]]; track step.entry.id) {
          <h3 #heading tabindex="-1">
            {{ 'iep.services.offer.step' | transloco: { n: at() + 1, of: steps.length } }}
            {{ step.entry | localName }}
          </h3>
          <p class="muted">{{ 'iep.services.types.' + step.type | transloco }}</p>
          @if (step.type === 'session') {
            <app-session-service-form
              [entry]="step.entry"
              [members]="store.iep()?.careTeam ?? []"
              [providerId]="data.providerId"
              cancelKey="iep.services.offer.skip"
              submitKey="iep.services.add.send"
              (closed)="next()"
              (saved)="next()"
            />
          } @else {
            <app-support-service-form
              [entry]="step.entry"
              [suggests]="data.suggests"
              cancelKey="iep.services.offer.skip"
              [submitKey]="texts + '.send'"
              (closed)="next()"
              (saved)="next()"
            />
          }
        }
      } @else {
        <p class="muted hint">{{ texts + '.dialogHint' | transloco }}</p>
        <app-offer-finder
          textKey="iep.services.offer"
          emptyKey="iep.services.offer.none"
          [offer]="byAge"
          [wordsOf]="wordsOf"
        >
          <ng-template let-services>
            <app-service-ticklist
              [services]="services"
              [ticked]="ticked()"
              [onTheIep]="onTheIep()"
              [startsAs]="data.suggests ? 'support' : data.providerId ? 'session' : null"
              [asksType]="!data.suggests"
              (changed)="tick($event)"
              (unticked)="untick($event)"
            />
          </ng-template>
        </app-offer-finder>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (!queue()) {
        <span class="muted" role="status">
          @if (ticked().size) {
            {{
              (isReady() ? 'iep.services.offer.ticked' : 'iep.services.offer.chooseType')
                | transloco: { n: ticked().size }
            }}
          }
        </span>
      }
      <button matButton type="button" mat-dialog-close [disabled]="store.busy()">
        {{ (at() ? 'iep.services.offer.leaveRest' : 'common.cancel') | transloco }}
      </button>
      @if (!queue()) {
        <button
          matButton="filled"
          type="button"
          [disabled]="!ticked().size || !isReady()"
          (click)="fillIn()"
        >
          {{ 'iep.services.offer.fillIn' | transloco }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    h3 {
      margin: 0 0 4px;
      font-size: 16px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0 0 16px;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class AddServicesDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly injector = inject(Injector);
  private readonly ref = inject<MatDialogRef<AddServicesDialog>>(MatDialogRef);
  protected readonly data = inject<AddServicesData>(MAT_DIALOG_DATA);
  protected readonly store = inject(IepStore);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  private readonly iepId = this.store.iep()!.id;
  protected readonly wordsOf = serviceWords;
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

  /** By the id of the entry, in the order they were ticked. */
  protected readonly ticked = signal<ReadonlyMap<string, TickedService>>(new Map());
  protected readonly isReady = computed(() => [...this.ticked().values()].every((t) => t.type));
  /** What is filled in; null while services are ticked. */
  protected readonly queue = signal<readonly TickedService[] | null>(null);
  protected readonly at = signal(0);

  constructor() {
    // The page behind says why.
    effect(() => {
      if (!this.mayAdd(this.store.iep())) this.ref.close();
    });
    // Once something was ticked, only its button closes it: a click beside it or the Escape key would lose it.
    effect(() => {
      this.ref.disableClose = this.hasUnsavedChanges();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.ticked().size > 0;
  }

  protected tick(ticked: TickedService): void {
    this.ticked.update((all) => new Map(all).set(ticked.entry.id, ticked));
  }

  protected untick({ id }: OfferedService): void {
    this.ticked.update((all) => new Map([...all].filter(([ticked]) => ticked !== id)));
  }

  protected fillIn(): void {
    this.queue.set([...this.ticked().values()]);
    this.focusStep();
  }

  /** The one before was saved, or skipped. */
  protected next(): void {
    if (this.at() + 1 === this.queue()!.length) {
      this.ref.close();
      return;
    }
    this.at.update((n) => n + 1);
    this.focusStep();
  }

  private focusStep(): void {
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }

  private mayAdd(iep: Iep | null): boolean {
    return !!iep && (this.data.suggests ? iep.services.canSuggest : iep.canEdit);
  }
}
