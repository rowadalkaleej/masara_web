import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  HasUnsavedChanges,
  LocalNamePipe,
  Tag,
  TagTone,
  localName,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { OwnTextState } from '../data-access/models';
import { IepSupportService } from '../data-access/service-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { SERVICE_ITEM_STYLES, ServiceDaysText } from '../ui/service-text';
import { FormInPlace } from './form-in-place';
import { ServiceActionForm, ServiceTask, SupportAction, maySend } from './service-action-form';
import { SupportServiceForm } from './support-service-form';

const TONES: Record<OwnTextState, TagTone> = {
  Waiting: 'gold',
  Rejected: 'danger',
  Approved: 'success',
};

/** A support service of the IEP, which is changed and ended where it stands, or one that was suggested, on which a Supervisor decides. */
@Component({
  selector: 'app-support-service-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    IepPersonPipe,
    LocalNamePipe,
    MatButton,
    ServiceActionForm,
    ServiceDaysText,
    SupportServiceForm,
    Tag,
  ],
  template: `
    @let s = service();
    @let shown = form();
    <h3 #heading tabindex="-1">
      {{ s.service | localName }}
      @if (isSuggestion() && s.suggestion) {
        <app-tag [tone]="tones[s.suggestion.status]">{{
          'iep.services.suggestions.states.' + s.suggestion.status | transloco
        }}</app-tag>
      } @else if (s.hasEnded) {
        <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
      }
    </h3>
    <dl class="fields">
      @if (s.suggestion; as by) {
        <dt>{{ 'iep.services.suggestions.by' | transloco }}</dt>
        <dd>
          {{ by.suggestedBy | iepPerson }} · <bdi>{{ by.suggestedAt | appDate }}</bdi>
        </dd>
        @if (by.status === 'Rejected') {
          <dt>{{ 'iep.services.suggestions.rejectedBy' | transloco }}</dt>
          <dd>
            {{ by.decidedBy | iepPerson }} · <bdi>{{ by.decidedAt | appDate }}</bdi>
            @if (by.reason) {
              <p class="text" dir="auto">{{ by.reason }}</p>
            }
          </dd>
        }
      }
      @if (shown !== 'edit') {
        <dt>{{ 'iep.services.goal' | transloco }}</dt>
        <dd class="text" dir="auto">{{ s.goal }}</dd>
        <dt>{{ 'iep.services.activities' | transloco }}</dt>
        <dd class="text" dir="auto">{{ s.activities }}</dd>
        <dt>{{ 'iep.services.responsible' | transloco }}</dt>
        <dd>{{ s.responsible | iepPerson }}</dd>
        @if (s.outsideCentre) {
          <dt>{{ 'iep.services.outsideCentre' | transloco }}</dt>
          <dd dir="auto">{{ s.outsideCentre }}</dd>
        }
        <dt>{{ 'iep.services.days' | transloco }}</dt>
        <dd><app-service-days [service]="s" /></dd>
      }
    </dl>
    @if (error(); as e) {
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
        </div>
      } @else if (s.suggestion?.status === 'Waiting') {
        <div class="actions">
          <button matButton="filled" type="button" [disabled]="store.busy()" (click)="approve()">
            {{ 'iep.services.suggestions.approve' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
          <button matButton="outlined" type="button" (click)="open('reject')">
            {{ 'iep.services.actions.reject.open' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
        </div>
      }
    }
  `,
  styles: [IEP_STYLES, SERVICE_ITEM_STYLES],
})
export class SupportServiceItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  protected readonly store = inject(IepStore);

  readonly service = input.required<IepSupportService>();
  readonly canEdit = input.required<boolean>();
  /** It is not part of the IEP. */
  readonly isSuggestion = input(false);

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly editor = viewChild(SupportServiceForm);
  private readonly action = viewChild(ServiceActionForm);

  protected readonly tones = TONES;
  protected readonly error = signal<string | null>(null);
  protected readonly place = new FormInPlace<'edit' | SupportAction>(() =>
    this.heading().nativeElement.focus(),
  );
  /** The open form, while it can still be sent. */
  protected readonly form = computed(() => {
    const form = this.place.opened();
    if (!form || !this.canEdit()) return null;
    return form === 'edit' || maySend(this.taskOf(form)) ? form : null;
  });

  hasUnsavedChanges(): boolean {
    return [this.editor(), this.action()].some((f) => f?.hasUnsavedChanges());
  }

  protected taskOf(action: SupportAction): ServiceTask {
    return { action, support: this.service() };
  }

  protected open(form: 'edit' | SupportAction): void {
    this.error.set(null);
    this.place.open(form);
  }

  protected async approve(): Promise<void> {
    const { id, service, suggestion } = this.service();
    const sure = await this.confirm.ask({
      titleKey: 'iep.services.suggestions.approval.title',
      messageKey: 'iep.services.suggestions.approval.message',
      params: { name: localName(this.language.code(), service.nameAr, service.nameEn) },
      acceptKey: 'iep.services.suggestions.approve',
    });
    if (!sure) return;
    this.error.set(null);
    this.store.save((iep) => this.api.approveSuggestion(iep, suggestion!.id), {
      refused: (key) => this.error.set(key),
      // One that somebody else approved stands among the services by now.
      stillShown: (iep) => iep.services.suggestedSupportServices.some((s) => s.id === id),
    });
  }
}
