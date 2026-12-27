import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, Tag } from '@shared';
import { IepSupportService } from '../data-access/service-models';
import { IEP_ITEM_STYLES, IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { ServiceDaysText } from '../ui/service-text';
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

/** A support service of the IEP, which is changed and ended where it stands, or one that was suggested, on which a Supervisor decides. */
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
  ],
  template: `
    @let s = service();
    @let shown = form();
    <h3 #heading tabindex="-1" [id]="titleId()">
      {{ s.service | localName }}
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
        <dd>{{ s.responsible | iepPerson }}</dd>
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
          <button matButton="outlined" type="button" (click)="place.open('edit')">
            {{ 'iep.edit' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
          @if (!s.hasEnded) {
            <button matButton="outlined" type="button" (click)="place.open('end')">
              {{ 'iep.services.actions.end.open' | transloco }}
              <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
            </button>
          }
        </div>
      } @else if (s.suggestion; as suggestion) {
        <app-suggestion-decision
          textKey="iep.services.suggestions"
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
  readonly service = input.required<IepSupportService>();
  readonly canEdit = input.required<boolean>();
  /** It is not part of the IEP. */
  readonly isSuggestion = input(false);
  protected readonly titleId = computed(() => {
    const { id, suggestion } = this.service();
    return this.isSuggestion() && suggestion ? suggestionTitleId(suggestion.id) : partTitleId(id);
  });

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly editor = viewChild(SupportServiceForm);
  private readonly action = viewChild(ServiceActionForm);
  private readonly decision = viewChild(SuggestionDecision);

  protected readonly place = new FormInPlace<'edit' | SupportAction>(() => this.focus());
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

  protected focus(): void {
    this.heading().nativeElement.focus();
  }
}
