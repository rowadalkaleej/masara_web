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
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, HasUnsavedChanges, TextLangDirective } from '@shared';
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
import { IepNonePipe } from '../ui/none-text';
import { fillUntouched, textControl } from './controls';
import { SectionCard, SectionEntry } from './section-card';
import { FormFrame, HeldOnField, SectionForm, WrittenField, heldOnControl } from './section-form';

const optional = () =>
  new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(SECTION_LONG_TEXT_MAX),
  });

/** One consultation: a new one, or one that is corrected. */
@Component({
  selector: 'app-consultation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    FormFrame,
    HeldOnField,
    MatFormField,
    MatInput,
    WrittenField,
  ],
  template: `
    @let id = entry()?.id ?? 'new';
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-held-on-field
        [label]="'iep.consultation.heldOn' | transloco"
        [inputId]="'held-on-' + id"
        [control]="c.heldOn"
      />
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
  /** Null for a new one. */
  readonly entry = input<IepConsultation | null>(null);

  protected readonly shortMax = SECTION_TEXT_MAX;
  protected readonly longMax = SECTION_LONG_TEXT_MAX;
  protected readonly texts = ['outcome', 'notes'] as const;
  protected readonly form = new FormGroup({
    heldOn: heldOnControl('iep.errors.consultation.in_future'),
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

  /** A care team member adds one too, and corrects their own. */
  protected override mayStill(iep: Iep): boolean {
    const { canAddEntry, entries } = iep.sections.consultation;
    const id = this.entry()?.id;
    return id ? entries.some((e) => e.id === id && e.canEdit) : canAddEntry;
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
  imports: [
    TranslocoPipe,
    AppDatePipe,
    ConsultationForm,
    IepNonePipe,
    IepPersonPipe,
    SectionCard,
    SectionEntry,
    TextLangDirective,
  ],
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
          [canEdit]="e.canEdit"
          [removeKey]="i.canEdit ? 'iep.consultation.remove' : null"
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
              <bdi>{{ e.addedBy | iepPerson }}</bdi> · <bdi>{{ e.addedAt | appDate }}</bdi>
            </dd>
            @if (e.correctedBy) {
              <dt>{{ 'iep.consultation.correctedBy' | transloco }}</dt>
              <dd>
                <bdi>{{ e.correctedBy | iepPerson }}</bdi> ·
                <bdi>{{ e.correctedAt | appDate }}</bdi>
              </dd>
            }
          </dl>
        </app-section-entry>
      } @empty {
        <p class="muted">
          {{
            'iep.consultation.' + (i.status === 'Draft' ? 'fromActive' : 'empty')
              | iepNone
              | transloco
          }}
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
