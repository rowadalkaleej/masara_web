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
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, Tag } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepCareTeamMember } from '../data-access/models';
import { IepSessionService, ProviderChanged } from '../data-access/service-models';
import { AccessMark } from '../ui/access-mark';
import { IEP_ITEM_STYLES, IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepMinutesPipe, ServiceDaysText } from '../ui/service-text';
import { FormInPlace } from './form-in-place';
import { partTitleId } from './iep-titles';
import { ServiceActionForm, ServiceTask, SessionAction, maySend } from './service-action-form';
import { SessionServiceForm } from './session-service-form';
import { TakeOverForm, leftToTakeOver } from './take-over-form';

type FormKind = 'edit' | 'takeOver' | SessionAction;

const ACTIONS: readonly SessionAction[] = ['provider', 'total', 'end'];

/** A session service of the IEP. Whoever may edit the IEP changes and ends it where it stands. */
@Component({
  selector: 'app-session-service-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AccessMark,
    IepMinutesPipe,
    IepPersonPipe,
    LocalNamePipe,
    MatButton,
    ServiceActionForm,
    ServiceDaysText,
    SessionServiceForm,
    Tag,
    TakeOverForm,
  ],
  template: `
    @let s = service();
    @let shown = form();
    <h3 #heading tabindex="-1" [id]="titleId()">
      {{ s.service | localName }}
      @if (s.hasEnded) {
        <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
      }
    </h3>
    <dl class="fields">
      <dt>{{ 'iep.services.provider' | transloco }}</dt>
      <dd>
        {{ s.provider | iepPerson }}
        @if (!s.hasEnded) {
          <app-access-mark [person]="s.provider" [members]="members()" />
        }
      </dd>
      @if (shown !== 'edit') {
        <dt>{{ 'iep.services.sessionsPerWeek' | transloco }}</dt>
        <dd>
          <bdi>{{ s.sessionsPerWeek }}</bdi>
        </dd>
        <dt>{{ 'iep.services.sessionMinutes' | transloco }}</dt>
        <dd>{{ s.sessionMinutes | iepMinutes }}</dd>
        <dt>{{ 'iep.services.mode' | transloco }}</dt>
        <dd>{{ 'iep.services.modes.' + s.mode | transloco }}</dd>
        <dt>{{ 'iep.services.days' | transloco }}</dt>
        <dd><app-service-days [service]="s" /></dd>
        <dt>{{ 'iep.services.total' | transloco }}</dt>
        <dd>
          @if (s.totalSessions === null) {
            {{ iepEnded() ? '—' : ('iep.services.totalUnknown' | transloco) }}
          } @else {
            <bdi>{{ s.totalSessions }}</bdi> ·
            {{ 'iep.services.' + totalKey() | transloco }}
          }
        </dd>
      }
    </dl>
    @if (shown) {
      <div class="form">
        @switch (shown) {
          @case ('edit') {
            <app-session-service-form
              [service]="s"
              (closed)="place.close()"
              (saved)="place.close()"
            />
          }
          @case ('takeOver') {
            <app-take-over-form
              [service]="s"
              [changed]="question()!"
              [members]="members()"
              (closed)="place.close()"
            />
          }
          @default {
            <app-service-action-form
              [task]="taskOf(shown)"
              [members]="members()"
              (closed)="done($event)"
            />
          }
        }
      </div>
    } @else if (canEdit()) {
      <div class="actions">
        <button matButton="outlined" type="button" (click)="place.open('edit')">
          {{ 'iep.edit' | transloco }}
          <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
        </button>
        @for (action of actions(); track action) {
          <button matButton="outlined" type="button" (click)="place.open(action)">
            {{ 'iep.services.actions.' + action + '.open' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: [IEP_STYLES, IEP_ITEM_STYLES],
})
export class SessionServiceItem implements HasUnsavedChanges {
  private readonly store = inject(IepStore);

  readonly service = input.required<IepSessionService>();
  readonly canEdit = input.required<boolean>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  protected readonly titleId = computed(() => partTitleId(this.service().id));
  protected readonly iepEnded = computed(() => !!this.store.iep()?.ended);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly editor = viewChild(SessionServiceForm);
  private readonly action = viewChild(ServiceActionForm);
  private readonly takeOver = viewChild(TakeOverForm);

  protected readonly place = new FormInPlace<FormKind>(() => this.heading().nativeElement.focus());
  /** What the last change of the provider left to ask. */
  protected readonly question = signal<ProviderChanged | null>(null);
  /** The open form, while it can still be sent. */
  protected readonly form = computed(() => {
    const form = this.place.opened();
    if (!form || !this.canEdit()) return null;
    if (form === 'edit') return form;
    if (form === 'takeOver') return this.asks(this.question()) ? form : null;
    return maySend(this.taskOf(form)) ? form : null;
  });
  /** Only the days within the IEP count, so a service that lies outside them gets none. */
  protected readonly totalKey = computed(() => {
    const { isTotalByHand, totalSessions } = this.service();
    if (isTotalByHand) return 'byHand';
    return totalSessions === 0 ? 'outsideTheIep' : 'calculated';
  });
  protected readonly actions = computed(() => ACTIONS.filter((a) => maySend(this.taskOf(a))));

  hasUnsavedChanges(): boolean {
    return [this.editor(), this.action(), this.takeOver()].some((f) => f?.hasUnsavedChanges());
  }

  protected taskOf(action: SessionAction): ServiceTask {
    return { action, session: this.service() };
  }

  /** Another provider is saved by now. The page asks who takes over the objectives of the previous one, if there are any. */
  protected done(changed: ProviderChanged | null): void {
    this.question.set(changed);
    if (this.asks(changed)) this.place.open('takeOver');
    else this.place.close();
  }

  private asks(changed: ProviderChanged | null): boolean {
    const iep = this.store.iep();
    return !!changed && !!iep && leftToTakeOver(changed, iep).length > 0;
  }
}
