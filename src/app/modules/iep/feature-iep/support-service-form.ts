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
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges, WaitsDirective } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { CENTRE_MAX, Iep, NOTE_MAX } from '../data-access/models';
import {
  IepSupportService,
  OfferedService,
  SupportServiceValues,
} from '../data-access/service-models';
import { supportServiceOf } from '../ui/service-text';
import { fillUntouched, textControl } from './controls';
import {
  EntryChoice,
  ServiceDaysFields,
  ServiceEntryField,
  dayControls,
  daysOf,
} from './service-fields';
import { StaffSearch } from './staff-search';

/** What a support service says: a new one, one that is suggested, or one that is on the IEP. */
@Component({
  selector: 'app-support-service-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ServiceDaysFields,
    ServiceEntryField,
    StaffSearch,
    MatButton,
    MatFormField,
    MatInput,
    WaitsDirective,
  ],
  template: `
    @let id = service()?.id ?? 'new';
    @let c = form.controls;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (service() && isDraft()) {
        <app-service-entry-field
          class="wide"
          [control]="c.serviceId"
          [current]="current()!"
          [idSuffix]="id"
        />
      }
      @for (text of texts; track text) {
        <app-form-field
          class="wide"
          [label]="'iep.services.' + text | transloco"
          [for]="text + '-' + id"
          [required]="true"
          [hint]="'iep.actions.reasonHint' | transloco: { max }"
          [control]="c[text]"
        >
          <mat-form-field>
            <textarea
              matInput
              rows="3"
              dir="auto"
              aria-required="true"
              [id]="text + '-' + id"
              [formControlName]="text"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      }
      <div class="form-grid">
        <app-staff-search
          [inputId]="'staff-' + id"
          [label]="'iep.services.responsible' | transloco"
          [hint]="'iep.services.responsibleHint' | transloco"
          [control]="c.responsibleId"
          [current]="service()?.responsible ?? null"
        />
        <app-form-field
          [label]="'iep.services.outsideCentre' | transloco"
          [for]="'centre-' + id"
          [hint]="'iep.services.outsideCentreHint' | transloco"
          [control]="c.outsideCentre"
        >
          <mat-form-field>
            <input
              matInput
              dir="auto"
              autocomplete="off"
              [id]="'centre-' + id"
              formControlName="outsideCentre"
            />
          </mat-form-field>
        </app-form-field>
        <app-service-days-fields [controls]="c" [idSuffix]="id" />
      </div>
      @if (service() && store.iep(); as iep) {
        <p class="muted">{{ 'iep.services.addedByMistake.' + iep.status | transloco }}</p>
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
    .wide {
      display: block;
      margin-block-end: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    p {
      margin: 16px 0 0;
    }
  `,
})
export class SupportServiceForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  /** One that is on the IEP. Without it, a new one is made from the `entry`. */
  readonly service = input<IepSupportService | null>(null);
  readonly entry = input<OfferedService | null>(null);
  /** A new one is only suggested. */
  readonly suggests = input(false);
  readonly cancelKey = input('common.cancel');
  readonly submitKey = input('common.save');
  /** Left without saving. */
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly max = NOTE_MAX;
  protected readonly texts = ['goal', 'activities'] as const;
  protected readonly form = new FormGroup({
    serviceId: new FormControl('', { nonNullable: true }),
    goal: textControl(NOTE_MAX),
    activities: textControl(NOTE_MAX),
    responsibleId: new FormControl<string | null>(null, Validators.required),
    outsideCentre: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(CENTRE_MAX),
    }),
    ...dayControls(),
  });
  protected readonly error = signal<string | null>(null);
  protected readonly isDraft = computed(() => this.store.iep()?.status === 'Draft');
  /** It has no sessions, so how the catalog would give them does not matter. */
  protected readonly current = computed<EntryChoice | null>(() => {
    const service = this.service();
    return service && { ...service.service, mode: 'Both' };
  });

  constructor() {
    effect(() => {
      const service = this.service();
      const entry = this.entry();
      untracked(() => {
        if (service) this.show(service);
        else if (entry) this.form.reset({ serviceId: entry.id });
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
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
    const typed = this.form.getRawValue();
    const values: SupportServiceValues = {
      serviceId: typed.serviceId,
      goal: typed.goal.trim(),
      activities: typed.activities.trim(),
      responsibleId: typed.responsibleId!,
      outsideCentre: typed.outsideCentre.trim() || null,
      ...daysOf(typed),
    };
    this.store.save((iep) => this.send(iep, values), {
      done: () => this.saved.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) =>
        this.suggests()
          ? iep.services.canSuggest
          : iep.canEdit && (!service || !!supportServiceOf(iep, service.id)),
    });
  }

  private send(iep: Iep, values: SupportServiceValues): Observable<Iep> {
    const service = this.service();
    if (service) return this.api.changeSupportService(iep, service.id, values);
    return this.suggests()
      ? this.api.suggestSupportService(iep, values)
      : this.api.addSupportService(iep, values);
  }

  private show(s: IepSupportService): void {
    fillUntouched(
      this.form,
      {
        serviceId: s.service.id,
        goal: s.goal,
        activities: s.activities,
        responsibleId: s.responsible.id,
        outsideCentre: s.outsideCentre ?? '',
        startDate: s.startDate ?? '',
        endDate: s.endDate ?? '',
      },
      [
        ['serviceId'],
        ['goal'],
        ['activities'],
        ['responsibleId'],
        ['outsideCentre'],
        ['startDate'],
        ['endDate'],
      ],
    );
  }
}
