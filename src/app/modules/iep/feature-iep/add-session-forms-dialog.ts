import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  Loaded,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { OfferedSessionForm } from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { OfferFinder } from './offer-finder';
import { entryWords } from './offer-search';
import { OfferedMarks } from './offer-ticklist';
import { OFFERED_STYLES } from './ticklist';

/** Adds session forms to the IEP. There is nothing to fill in, so each is saved at once and the dialog stays for the next. */
@Component({
  selector: 'app-add-session-forms-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    OfferFinder,
    OfferedMarks,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'iep.sessionForms.add.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <p class="muted hint">{{ 'iep.sessionForms.add.dialogHint' | transloco }}</p>
      <app-offer-finder
        textKey="iep.sessionForms.offer"
        emptyKey="iep.sessionForms.offer.none"
        [offer]="byAge"
        [wordsOf]="wordsOf"
      >
        <ng-template let-forms>
          <ul>
            @for (f of forms; track f.id) {
              <li class="offered">
                <h3 #name tabindex="-1">
                  <bdi>{{ f | localName }}</bdi>
                </h3>
                <app-offered-marks [entry]="f" linkedKey="iep.sessionForms.offer.linked" />
                @if (f.discipline) {
                  <p class="muted">
                    {{ 'iep.sessionForms.discipline' | transloco }}:
                    <bdi>{{ f.discipline | localName }}</bdi>
                  </p>
                }
                @if (onTheIep().has(f.id)) {
                  <p class="muted">{{ 'iep.sessionForms.offer.onTheIep' | transloco }}</p>
                } @else {
                  <button
                    matButton="outlined"
                    type="button"
                    [appWaits]="store.busy()"
                    (click)="add(f, name)"
                  >
                    {{ 'iep.sessionForms.add.send' | transloco }}
                    <span class="cdk-visually-hidden">{{ f | localName }}</span>
                  </button>
                }
              </li>
            }
          </ul>
        </ng-template>
      </app-offer-finder>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
        {{ 'common.close' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    OFFERED_STYLES,
    `
      .offered {
        display: grid;
        gap: 8px;
        justify-items: start;
      }
      h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
      }
      p {
        margin: 0;
      }
      .hint {
        margin-block-end: 16px;
      }
    `,
  ],
})
export class AddSessionFormsDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<AddSessionFormsDialog>>(MatDialogRef);
  protected readonly store = inject(IepStore);

  private readonly iepId = this.store.iep()!.id;
  protected readonly error = signal<string | null>(null);
  protected readonly wordsOf = entryWords;
  /** Read again after a refusal: it is out of date then. */
  protected readonly byAge = Loaded.following(() => {
    this.store.outdated();
    return this.api.sessionFormOffer(this.iepId);
  }).map((o) => ({ fitting: o.sessionForms, others: o.otherAges }));
  protected readonly onTheIep = computed(
    () => new Set(this.store.iep()?.sessionForms.map((f) => f.sessionForm.id)),
  );

  constructor() {
    staysOpenWhile(() => this.store.busy());
    // The page behind says why.
    effect(() => {
      if (!this.store.iep()?.canEdit) this.ref.close();
    });
  }

  hasUnsavedChanges(): boolean {
    return false;
  }

  /** @param name Takes the focus, because the button goes. */
  protected add({ id }: OfferedSessionForm, name: HTMLElement): void {
    this.error.set(null);
    this.store.save((iep) => this.api.addSessionForm(iep, id), {
      done: () => name.focus(),
      refused: (key) => this.error.set(key),
    });
  }
}
