import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, Tag, translationChanges } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepCareTeamMember } from '../data-access/models';
import { IepSessionService, ProviderChanged } from '../data-access/service-models';
import { AccessMark } from '../ui/access-mark';
import { IEP_ITEM_STYLES, IEP_STYLES, IepPersonPipe, isolated, personName } from '../ui/iep-ui';
import { IepMinutesPipe, ServiceDaysText, sessionServiceOf } from '../ui/service-text';
import { countText, sessionsText } from '../ui/setting-text';
import { EntryRemoval } from './entry-removal';
import { FormInPlace } from './form-in-place';
import { partTitleId } from './iep-titles';
import { ServiceActionForm, ServiceTask, SessionAction, maySend } from './service-action-form';
import { SessionServiceForm } from './session-service-form';
import { TakeOverForm, leftToTakeOver } from './take-over-form';

type FormKind = 'edit' | 'takeOver' | SessionAction;

const ACTIONS: readonly SessionAction[] = ['provider', 'total', 'end'];

/** A session service of the IEP. Whoever may edit the IEP changes and ends it where it stands, and takes it off a Draft. */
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
            <bdi>{{ s.totalSessions }}</bdi> · {{ 'iep.services.' + totalKey() | transloco
            }}{{ extra() }}
          }
        </dd>
      }
    </dl>
    @if (removal.error() ?? notAdded(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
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
        <button matButton="outlined" type="button" (click)="open('edit')">
          {{ 'iep.edit' | transloco }}
          <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
        </button>
        @for (action of actions(); track action) {
          <button matButton="outlined" type="button" (click)="open(action)">
            {{ 'iep.services.actions.' + action + '.open' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
        }
        @if (canAddSession()) {
          <button
            #adder
            matButton="outlined"
            type="button"
            [disabled]="store.busy()"
            (click)="addSession()"
          >
            {{ 'iep.sessions.add' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
        }
        @if (canRemove()) {
          <button matButton="outlined" type="button" [disabled]="store.busy()" (click)="remove()">
            {{ 'common.remove' | transloco }}
            <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: [IEP_STYLES, IEP_ITEM_STYLES],
})
export class SessionServiceItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(IepStore);

  readonly service = input.required<IepSessionService>();
  readonly canEdit = input.required<boolean>();
  readonly canRemove = input.required<boolean>();
  /** It is gone, and the focus with it. */
  readonly removed = output<void>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  protected readonly titleId = computed(() => partTitleId(this.service().id));
  protected readonly iepEnded = computed(() => !!this.store.iep()?.ended);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly adder = viewChild('adder', { read: ElementRef<HTMLElement> });
  private readonly editor = viewChild(SessionServiceForm);
  private readonly action = viewChild(ServiceActionForm);
  private readonly takeOver = viewChild(TakeOverForm);

  protected readonly place = new FormInPlace<FormKind>(() => this.heading().nativeElement.focus());
  protected readonly removal = new EntryRemoval();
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
  /** ", 2 of them extra": those that were added are in a total that is worked out. */
  protected readonly extra = computed(() => {
    this.translations();
    const { extraSessions } = this.service();
    return extraSessions
      ? this.t('iep.services.withExtra', {
          extra: countText('iep.services.extra', extraSessions, this.language.code(), this.t),
        })
      : '';
  });
  /** A Draft has no sessions yet, and one that has ended gets no more. */
  protected readonly canAddSession = computed(
    () => this.store.iep()?.status === 'Active' && !this.service().hasEnded,
  );
  /** Why no session was added. */
  protected readonly notAdded = signal<string | null>(null);
  protected readonly actions = computed(() => ACTIONS.filter((a) => maySend(this.taskOf(a))));

  hasUnsavedChanges(): boolean {
    return [this.editor(), this.action(), this.takeOver()].some((f) => f?.hasUnsavedChanges());
  }

  protected taskOf(action: SessionAction): ServiceTask {
    return { action, session: this.service() };
  }

  protected open(form: FormKind): void {
    this.removal.forget();
    this.notAdded.set(null);
    this.place.open(form);
  }

  /** One more without a day. It takes a press each, and the focus stays for the next one. */
  protected addSession(): void {
    const { id } = this.service();
    this.notAdded.set(null);
    this.store.save((iep) => this.api.addExtraSession(iep, id), {
      saidKey: 'iep.sessions.added',
      done: () =>
        afterNextRender(() => this.adder()?.nativeElement.focus(), { injector: this.injector }),
      refused: (key) => this.notAdded.set(key),
      stillShown: (iep) => !!sessionServiceOf(iep, id),
    });
  }

  protected remove(): void {
    const { id, service, provider, isTotalByHand, totalSessions } = this.service();
    const also =
      isTotalByHand &&
      this.t('iep.services.remove.session.total', {
        sessions: sessionsText(totalSessions ?? 0, this.language.code(), this.t),
      });
    void this.removal.ask(
      service,
      'iep.services.remove.session',
      (iep) => this.api.removeService(iep, 'session-services', id),
      {
        params: {
          // An IEP can have the same service twice.
          provider: isolated(personName(provider, this.language.code())),
          also: also ? ` ${also}` : '',
        },
        done: () => this.removed.emit(),
        stillShown: (iep) => !!sessionServiceOf(iep, id),
      },
    );
  }

  /** Another provider is saved by now. The page asks who takes over the objectives of the previous one, if there are any. */
  protected done(changed: ProviderChanged | null): void {
    this.question.set(changed);
    if (this.asks(changed)) this.place.open('takeOver');
    else this.place.close();
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);

  private asks(changed: ProviderChanged | null): boolean {
    const iep = this.store.iep();
    return !!changed && !!iep && leftToTakeOver(changed, iep).length > 0;
  }
}
