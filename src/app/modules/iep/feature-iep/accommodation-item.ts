import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  LocalNamePipe,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { IepAccommodation } from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IEP_ITEM_STYLES, IEP_STYLES, IepNamesPipe } from '../ui/iep-ui';
import { AccommodationForm } from './accommodation-form';
import { EntryRemoval } from './entry-removal';
import { FormInPlace } from './form-in-place';
import {
  SuggestionDecision,
  SuggestionFacts,
  SuggestionState,
  suggestionTitleId,
} from './suggestion';

/** An accommodation of the IEP, which is edited and removed where it stands, or one that was suggested, on which a Supervisor decides. */
@Component({
  selector: 'app-accommodation-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AccommodationForm,
    IepNamesPipe,
    LocalNamePipe,
    MatButton,
    SuggestionDecision,
    SuggestionFacts,
    SuggestionState,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let a = accommodation();
    <h4 #heading tabindex="-1" [attr.id]="titleId()">
      <bdi>{{ a.accommodation | localName }}</bdi>&ngsp;
      @if (isSuggestion() && a.suggestion) {
        <app-suggestion-state
          [status]="a.suggestion.status"
          textKey="iep.accommodations.suggestions"
        />
      }
    </h4>
    @if (a.suggestion; as suggestion) {
      <app-suggestion-facts [suggestion]="suggestion" textKey="iep.accommodations.suggestions" />
    }
    @if (removal.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (edits()) {
      <div class="form">
        <app-accommodation-form
          [accommodation]="a"
          (closed)="place.close()"
          (saved)="place.close()"
        />
      </div>
    } @else {
      <dl class="fields">
        @if (isSuggestion()) {
          <dt>{{ 'iep.accommodations.type' | transloco }}</dt>
          <dd>{{ 'iep.accommodations.types.' + a.type | transloco }}</dd>
        }
        <dt>{{ 'iep.accommodations.subjects' | transloco }}</dt>
        <dd>
          @if (a.forAllSubjects) {
            {{ 'iep.accommodations.allSubjects' | transloco }}
          } @else {
            <app-sentence [names]="a.subjects | iepNames" />
          }
        </dd>
        @if (a.note) {
          <dt>{{ 'iep.accommodations.note' | transloco }}</dt>
          <dd class="text">
            <bdi>{{ a.note }}</bdi>
          </dd>
        }
      </dl>
      @if (!canEdit()) {
        <!-- To read only. -->
      } @else if (!isSuggestion()) {
        <div class="actions">
          <button matButton="outlined" type="button" (click)="edit()">
            {{ 'iep.edit' | transloco }}
            <span class="cdk-visually-hidden">{{ a.accommodation | localName }}</span>
          </button>
          <button matButton="outlined" type="button" [appWaits]="store.busy()" (click)="remove()">
            {{ 'common.remove' | transloco }}
            <span class="cdk-visually-hidden">{{ a.accommodation | localName }}</span>
          </button>
        </div>
      } @else if (a.suggestion; as suggestion) {
        <app-suggestion-decision
          textKey="iep.accommodations.suggestions"
          [suggestion]="suggestion"
          [name]="a.accommodation | localName"
          [itemId]="a.id"
          (closed)="focus()"
        />
      }
    }
  `,
  styles: [
    IEP_STYLES,
    IEP_ITEM_STYLES,
    `
      h4 {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin: 0 0 8px;
        font-size: 14px;
        font-weight: 500;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class AccommodationItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly accommodation = input.required<IepAccommodation>();
  readonly canEdit = input.required<boolean>();
  /** It is not part of the IEP. */
  readonly isSuggestion = input(false);
  protected readonly titleId = computed(() => {
    const { suggestion } = this.accommodation();
    return this.isSuggestion() && suggestion ? suggestionTitleId(suggestion.id) : null;
  });
  /** It is gone, and the focus with it. */
  readonly removed = output<void>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly editor = viewChild(AccommodationForm);
  private readonly decision = viewChild(SuggestionDecision);

  protected readonly removal = new EntryRemoval();
  protected readonly place = new FormInPlace<'edit'>(() => this.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());

  hasUnsavedChanges(): boolean {
    return [this.editor(), this.decision()].some((f) => f?.hasUnsavedChanges());
  }

  protected focus(): void {
    this.heading().nativeElement.focus();
  }

  protected edit(): void {
    this.removal.forget();
    this.place.open('edit');
  }

  protected remove(): void {
    const { id, accommodation } = this.accommodation();
    void this.removal.ask(
      accommodation,
      'iep.accommodations.remove',
      (iep) => this.api.removeAccommodation(iep, id),
      {
        done: () => this.removed.emit(),
        stillShown: (iep) => iep.accommodations.items.some((a) => a.id === id),
      },
    );
  }
}
