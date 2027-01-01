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
import { HasUnsavedChanges, LocalNamePipe, Tag, WaitsDirective, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepSupportService } from '../data-access/service-models';
import { IEP_ITEM_STYLES, IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { ServiceDaysText, supportServiceOf } from '../ui/service-text';
import { EntryRemoval } from './entry-removal';
import { FormInPlace } from './form-in-place';
import { partTitleId } from './iep-titles';
import { ServiceActionForm, ServiceTask, SupportAction, maySend } from './service-action-form';
import {
  SuggestionDecision,
  SuggestionFacts,
  SuggestionState,
  suggestionTitleId,
} from './suggestion';
import { SupportServiceForm } from './support-service-form';

/** A support service of the IEP, which is changed, ended and taken off a Draft where it stands, or one that was suggested, on which a Supervisor decides. */
@Component({
  selector: 'app-support-service-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepPersonPipe,
    LocalNamePipe,
    MatButton,
    ServiceActionForm,
    ServiceDaysText,
    SuggestionDecision,
    SuggestionFacts,
    SuggestionState,
    SupportServiceForm,
    Tag,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let s = service();
    @let shown = form();
    <h3 #heading tabindex="-1" [id]="titleId()">
      <bdi>{{ s.service | localName }}</bdi>&ngsp;
      @if (isSuggestion() && s.suggestion) {
        <app-suggestion-state [status]="s.suggestion.status" textKey="iep.services.suggestions" />
      } @else if (s.hasEnded) {
        <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
      }
    </h3>
    @if (s.suggestion; as suggestion) {
      <app-suggestion-facts [suggestion]="suggestion" textKey="iep.services.suggestions" />
    }
    @if (shown !== 'edit') {
      <dl class="fields">
        <dt>{{ 'iep.services.goal' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ s.goal }}</bdi>
        </dd>
        <dt>{{ 'iep.services.activities' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ s.activities }}</bdi>
        </dd>
        <dt>{{ 'iep.services.responsible' | transloco }}</dt>
        <dd>
          <bdi>{{ s.responsible | iepPerson }}</bdi>
        </dd>
        @if (s.outsideCentre) {
          <dt>{{ 'iep.services.outsideCentre' | transloco }}</dt>
          <dd>
            <bdi>{{ s.outsideCentre }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.services.days' | transloco }}</dt>
        <dd><app-service-days [service]="s" /></dd>
      </dl>
    }
    @if (removal.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (shown === 'edit') {
      <div class="form">
        <app-support-service-form [service]="s" (closed)="place.close()" (saved)="place.close()" />
      </div>
    } @else if (shown) {
      <div class="form">
        <app-service-action-form [task]="taskOf(shown)" (closed)="place.close()" />
      </div>
    } @else if (canEdit()) {
      @if (!isSuggestion()) {
        <div class="actions">
          <button matButton="outlined" type="button" (click)="open('edit')">
            {{ 'iep.edit' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
          @if (!s.hasEnded) {
            <button matButton="outlined" type="button" (click)="open('end')">
              {{ 'iep.services.actions.end.open' | transloco }}
              <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
            </button>
          }
          @if (canRemove()) {
            <button matButton="outlined" type="button" [appWaits]="store.busy()" (click)="remove()">
              {{ 'common.remove' | transloco }}
              <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
            </button>
          }
        </div>
      } @else if (s.suggestion; as suggestion) {
        <app-suggestion-decision
          textKey="iep.services.suggestions"
          [approvalKey]="'iep.services.suggestions.approval.message.' + store.iep()?.status"
          [suggestion]="suggestion"
          [name]="s.service | localName"
          [itemId]="s.id"
          (closed)="focus()"
        />
      }
    }
  `,
  styles: [IEP_STYLES, IEP_ITEM_STYLES],
})
export class SupportServiceItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly service = input.required<IepSupportService>();
  readonly canEdit = input.required<boolean>();
  /** Never one that was only suggested: that is rejected. */
  readonly canRemove = input(false);
  /** It is not part of the IEP. */
  readonly isSuggestion = input(false);
  /** It is gone, and the focus with it. */
  readonly removed = output<void>();
  protected readonly titleId = computed(() => {
    const { id, suggestion } = this.service();
    return this.isSuggestion() && suggestion ? suggestionTitleId(suggestion.id) : partTitleId(id);
  });

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly editor = viewChild(SupportServiceForm);
  private readonly action = viewChild(ServiceActionForm);
  private readonly decision = viewChild(SuggestionDecision);

  protected readonly place = new FormInPlace<'edit' | SupportAction>(() => this.focus());
  protected readonly removal = new EntryRemoval();
  /** The open form, while it can still be sent. */
  protected readonly form = computed(() => {
    const form = this.place.opened();
    if (!form || !this.canEdit()) return null;
    return form === 'edit' || maySend(this.taskOf(form)) ? form : null;
  });

  hasUnsavedChanges(): boolean {
    return [this.editor(), this.action(), this.decision()].some((f) => f?.hasUnsavedChanges());
  }

  protected taskOf(action: SupportAction): ServiceTask {
    return { action, support: this.service() };
  }

  protected open(form: 'edit' | SupportAction): void {
    this.removal.forget();
    this.place.open(form);
  }

  protected remove(): void {
    const { id, service } = this.service();
    void this.removal.ask(
      service,
      'iep.services.remove.support',
      (iep) => this.api.removeService(iep, 'support-services', id),
      {
        done: () => this.removed.emit(),
        stillShown: (iep) => !!supportServiceOf(iep, id),
      },
    );
  }

  protected focus(): void {
    this.heading().nativeElement.focus();
  }
}
