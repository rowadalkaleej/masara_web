import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, WaitsDirective, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepCareTeamMember } from '../data-access/models';
import {
  IepSessionService,
  OfferedService,
  SESSION_MODES,
  SessionMode,
  SessionServiceValues,
} from '../data-access/service-models';
import { sessionServiceOf } from '../ui/service-text';
import { fillUntouched, numberControl } from './controls';
import { MemberSelect, withAccess } from './member-select';
import {
  EntryChoice,
  ServiceDaysFields,
  ServiceEntryField,
  dayControls,
  daysOf,
} from './service-fields';
import { SessionsRemoval } from './sessions-removal';

/** The limits are those of the API. */
const MAX_PER_WEEK = 50;
const [MIN_MINUTES, MAX_MINUTES] = [5, 240];

/**
 * What a Supervisor sets on a session service: a new one, which starts from the defaults of the catalog, or one that is on
 * the IEP. The provider and the total of the latter have forms of their own.
 */
@Component({
  selector: 'app-session-service-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MemberSelect,
    ServiceDaysFields,
    ServiceEntryField,
    MatButton,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let id = service()?.id ?? 'new';
    @let c = form.controls;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div class="form-grid">
        @if (current(); as now) {
          @if (isDraft()) {
            <app-service-entry-field
              [control]="c.serviceId"
              [current]="now"
              [idSuffix]="id"
              (chosen)="chooseEntry($event)"
            />
          }
        } @else {
          <app-member-select
            [members]="members()"
            [inputId]="'provider-' + id"
            [label]="'iep.services.provider' | transloco"
            [control]="c.providerId"
          />
        }
        <app-form-field
          [label]="'iep.services.sessionsPerWeek' | transloco"
          [for]="'per-week-' + id"
          [required]="true"
          [control]="c.sessionsPerWeek"
        >
          <mat-form-field>
            <input
              matInput
              type="number"
              dir="ltr"
              aria-required="true"
              [id]="'per-week-' + id"
              formControlName="sessionsPerWeek"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'iep.services.sessionMinutesField' | transloco"
          [for]="'minutes-' + id"
          [required]="true"
          [control]="c.sessionMinutes"
        >
          <mat-form-field>
            <input
              matInput
              type="number"
              dir="ltr"
              aria-required="true"
              [id]="'minutes-' + id"
              formControlName="sessionMinutes"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'iep.services.mode' | transloco"
          [for]="'mode-' + id"
          [required]="true"
          [control]="c.mode"
        >
          <mat-form-field>
            <mat-select
              [id]="'mode-' + id"
              [aria-labelledby]="'mode-' + id + '-label'"
              formControlName="mode"
            >
              @for (mode of modes(); track mode) {
                <mat-option [value]="mode">{{
                  'iep.services.modes.' + mode | transloco
                }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-service-days-fields [controls]="c" [idSuffix]="id" />
      </div>
      @if (service() && store.iep(); as iep) {
        <p class="muted">{{ 'iep.services.addedByMistake.' + iep.status | transloco }}</p>
      } @else {
        <p class="muted">{{ 'iep.services.totalLater' | transloco }}</p>
      }
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ cancelKey() | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ submitKey() | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    p {
      margin: 16px 0 0;
    }
  `,
})
export class SessionServiceForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly removal = new SessionsRemoval();
  protected readonly store = inject(IepStore);

  /** One that is on the IEP. Without it, a new one is made from the `entry`. */
  readonly service = input<IepSessionService | null>(null);
  readonly entry = input<OfferedService | null>(null);
  /** The care team. */
  readonly members = input<readonly IepCareTeamMember[]>([]);
  /** Who gives a new one, when that is known from the start. */
  readonly providerId = input<string | null>(null);
  readonly cancelKey = input('common.cancel');
  readonly submitKey = input('common.save');
  /** Left without saving. */
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly form = new FormGroup({
    serviceId: new FormControl('', { nonNullable: true }),
    providerId: new FormControl<string | null>(null, Validators.required),
    sessionsPerWeek: numberControl(1, MAX_PER_WEEK, Validators.required),
    sessionMinutes: numberControl(MIN_MINUTES, MAX_MINUTES, Validators.required),
    mode: new FormControl<SessionMode | null>(null, Validators.required),
    ...dayControls(),
  });
  protected readonly error = signal<string | null>(null);
  protected readonly isDraft = computed(() => this.store.iep()?.status === 'Draft');
  protected readonly current = computed<EntryChoice | null>(() => {
    const service = this.service();
    return service && { ...service.service, mode: service.offeredMode };
  });
  private readonly otherEntry = signal<EntryChoice | null>(null);
  /** What the catalog says of the entry is kept to. */
  protected readonly modes = computed(() => {
    const offered =
      this.otherEntry()?.mode ?? this.service()?.offeredMode ?? this.entry()?.mode ?? 'Both';
    return offered === 'Both' ? SESSION_MODES : [offered];
  });

  constructor() {
    effect(() => {
      const service = this.service();
      const entry = this.entry();
      untracked(() => {
        if (service) this.show(service);
        else if (entry) this.start(entry);
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /** The numbers stay: the defaults of the catalog are for a new service. */
  protected chooseEntry(entry: EntryChoice): void {
    this.otherEntry.set(entry);
    const { mode } = this.form.controls;
    if (entry.mode === 'Both' || entry.mode === mode.value) return;
    mode.setValue(entry.mode);
    mode.markAsDirty();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('validation.failed');
      return;
    }
    const service = this.service();
    if (service && !this.form.dirty) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const { providerId, ...typed } = this.form.getRawValue();
    const values: SessionServiceValues = {
      serviceId: typed.serviceId,
      sessionsPerWeek: typed.sessionsPerWeek!,
      sessionMinutes: typed.sessionMinutes!,
      mode: typed.mode!,
      ...daysOf(typed),
    };
    this.removal.save(
      (iep, confirmed) =>
        service
          ? this.api.changeSessionService(iep, service.id, values, confirmed)
          : this.api.addSessionService(iep, { ...values, providerId: providerId! }),
      {
        done: () => this.saved.emit(),
        refused: (key) => this.error.set(key),
        stillShown: (iep) => iep.canEdit && (!service || !!sessionServiceOf(iep, service.id)),
      },
    );
  }

  /** A new one, with the defaults of the catalog. */
  private start(entry: OfferedService): void {
    const known = withAccess(this.members()).some((m) => m.user.id === this.providerId());
    this.form.reset({
      serviceId: entry.id,
      providerId: known ? this.providerId() : null,
      sessionsPerWeek: entry.sessionsPerWeek,
      sessionMinutes: entry.sessionMinutes,
      mode: entry.mode === 'Both' ? null : entry.mode,
    });
  }

  private show(s: IepSessionService): void {
    this.form.controls.providerId.disable();
    fillUntouched(
      this.form,
      {
        serviceId: s.service.id,
        providerId: s.provider.id,
        sessionsPerWeek: s.sessionsPerWeek,
        sessionMinutes: s.sessionMinutes,
        mode: s.mode,
        startDate: s.startDate ?? '',
        endDate: s.endDate ?? '',
      },
      [['serviceId', 'mode'], ['sessionsPerWeek'], ['sessionMinutes'], ['startDate'], ['endDate']],
    );
  }
}
