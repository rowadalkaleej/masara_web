import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChildren,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, todayIn } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { Iep } from '../data-access/models';
import {
  IepConsultation,
  SECTION_LONG_TEXT_MAX,
  SECTION_TEXT_MAX,
  TOPIC_MAX,
} from '../data-access/section-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { fillUntouched, textControl } from './controls';
import { SectionCard, SectionEntry } from './section-card';
import { FormFrame, SectionForm, WrittenField } from './section-form';

const optional = () =>
  new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(SECTION_LONG_TEXT_MAX),
  });

/** One consultation: a new one, or one that a Supervisor corrects. */
@Component({
  selector: 'app-consultation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    MatFormField,
    MatInput,
    WrittenField,
  ],
  template: `
    @let id = entry()?.id ?? 'new';
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-form-field
        [label]="'iep.consultation.heldOn' | transloco"
        [for]="'held-on-' + id"
        [required]="true"
        [control]="c.heldOn"
      >
        <mat-form-field>
          <input
            matInput
            type="date"
            aria-required="true"
            [id]="'held-on-' + id"
            [max]="today"
            [formControl]="c.heldOn"
          />
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'iep.consultation.topic' | transloco"
        [for]="'topic-' + id"
        [required]="true"
        [control]="c.topic"
      >
        <mat-form-field>
          <input
            matInput
            dir="auto"
            autocomplete="off"
            aria-required="true"
            [id]="'topic-' + id"
            [formControl]="c.topic"
          />
        </mat-form-field>
      </app-form-field>
      <app-written-field
        [label]="'iep.consultation.participants' | transloco"
        [inputId]="'participants-' + id"
        [control]="c.participants"
        [max]="shortMax"
        [required]="true"
      />
      @for (text of texts; track text) {
        <app-written-field
          [label]="'iep.consultation.' + text + 'Field' | transloco"
          [inputId]="text + '-' + id"
          [control]="c[text]"
          [max]="longMax"
        />
      }
    </app-form-frame>
  `,
})
export class ConsultationForm extends SectionForm {
  private readonly settings = inject(EffectiveSettingsService);

  /** Null for a new one. */
  readonly entry = input<IepConsultation | null>(null);

  protected readonly shortMax = SECTION_TEXT_MAX;
  protected readonly longMax = SECTION_LONG_TEXT_MAX;
  protected readonly texts = ['outcome', 'notes'] as const;
  /** Where the school is, which can be a day away from the computer. */
  protected readonly today = todayIn(this.settings.timeZone());
  protected readonly form = new FormGroup({
    heldOn: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        ({ value }) =>
          value > this.today ? { api: { code: 'iep.errors.consultation.in_future' } } : null,
      ],
    }),
    topic: textControl(TOPIC_MAX),
    participants: textControl(SECTION_TEXT_MAX),
    outcome: optional(),
    notes: optional(),
  });

  constructor() {
    super();
    effect(() => {
      const entry = this.entry();
      if (!entry) return;
      const { heldOn, topic, participants, outcome, notes } = entry;
      untracked(() =>
        fillUntouched(
          this.form,
          { heldOn, topic, participants, outcome: outcome ?? '', notes: notes ?? '' },
          [['heldOn'], ['topic'], ['participants'], ['outcome'], ['notes']],
        ),
      );
    });
  }

  protected isNew(): boolean {
    return !this.entry();
  }

  /** A care team member adds one, and only a Supervisor corrects it. */
  protected override mayStill(iep: Iep): boolean {
    return this.isNew() ? iep.sections.consultation.canAddEntry : iep.canEdit;
  }

  protected isThere(iep: Iep): boolean {
    const id = this.entry()?.id;
    return !id || iep.sections.consultation.entries.some((e) => e.id === id);
  }

  protected send(iep: Iep): Observable<Iep> {
    const { heldOn, topic, participants, outcome, notes } = this.form.getRawValue();
    return this.api.saveConsultation(iep, this.entry()?.id ?? null, {
      heldOn,
      participants: participants.trim(),
      topic: topic.trim(),
      outcome: outcome.trim() || null,
      notes: notes.trim() || null,
    });
  }
}

/** The log of the consultations, the last held first. */
@Component({
  selector: 'app-consultation-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, ConsultationForm, IepPersonPipe, SectionCard, SectionEntry],
  template: `
    @let i = iep();
    @let log = i.sections.consultation;
    <app-section-card
      #card
      section="Consultation"
      [state]="log.section"
      [addKey]="log.canAddEntry ? 'iep.consultation.add' : null"
      (gone)="gone.emit()"
    >
      <ng-template #adder><app-consultation-form (closed)="card.close()" /></ng-template>
      <p class="muted">{{ 'iep.consultation.notForGuardian' | transloco }}</p>
      @for (e of log.entries; track e.id) {
        <app-section-entry
          #item
          [entryId]="e.id"
          [name]="e.topic"
          [canEdit]="i.canEdit"
          removeKey="iep.consultation.remove"
          [remove]="remove"
          [isThere]="isThere"
          (removed)="card.focus()"
        >
          <ng-template #editor>
            <app-consultation-form [entry]="e" (closed)="item.close()" />
          </ng-template>
          <dl class="fields">
            <dt>{{ 'iep.consultation.heldOn' | transloco }}</dt>
            <dd>
              <bdi>{{ e.heldOn | appDate }}</bdi>
            </dd>
            <dt>{{ 'iep.consultation.participants' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ e.participants }}</bdi>
            </dd>
            @if (e.outcome) {
              <dt>{{ 'iep.consultation.outcome' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ e.outcome }}</bdi>
              </dd>
            }
            @if (e.notes) {
              <dt>{{ 'iep.consultation.notes' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ e.notes }}</bdi>
              </dd>
            }
            <dt>{{ 'iep.consultation.addedBy' | transloco }}</dt>
            <dd>
              {{ e.addedBy | iepPerson }} · <bdi>{{ e.addedAt | appDate }}</bdi>
            </dd>
            @if (e.correctedBy) {
              <dt>{{ 'iep.consultation.correctedBy' | transloco }}</dt>
              <dd>
                {{ e.correctedBy | iepPerson }} · <bdi>{{ e.correctedAt | appDate }}</bdi>
              </dd>
            }
          </dl>
        </app-section-entry>
      } @empty {
        <p class="muted">
          {{ 'iep.consultation.' + (i.status === 'Draft' ? 'fromActive' : 'empty') | transloco }}
        </p>
      }
    </app-section-card>
  `,
  styles: [IEP_STYLES, 'p { margin: 0 0 8px; }'],
})
export class ConsultationCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);

  readonly iep = input.required<Iep>();
  readonly gone = output<void>();
  private readonly forms = viewChildren(ConsultationForm);

  protected readonly remove = (iep: Iep, id: string) => this.api.removeConsultation(iep, id);
  protected readonly isThere = (iep: Iep, id: string) =>
    iep.sections.consultation.entries.some((e) => e.id === id);

  hasUnsavedChanges(): boolean {
    return this.forms().some((f) => f.hasUnsavedChanges());
  }
}
