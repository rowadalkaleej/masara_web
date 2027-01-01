import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  FormField,
  HasUnsavedChanges,
  Tag,
  TagTone,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, NOTE_MAX, OwnTextState } from '../data-access/models';
import { IepSuggestion } from '../data-access/service-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { FormInPlace } from './form-in-place';

const TONES: Record<OwnTextState, TagTone> = {
  Waiting: 'waiting',
  Rejected: 'problem',
  Approved: 'success',
};

/** Whether a suggestion of whatever kind still stands among those that are not part of the IEP. */
const isSuggested = (iep: Iep, id: string): boolean =>
  [...iep.services.suggestedSupportServices, ...iep.accommodations.suggested].some(
    (s) => s.suggestion?.id === id,
  );

/** The id of the name of what is suggested, which takes the focus when something leads there. */
export const suggestionTitleId = (suggestionId: string): string => `suggestion-${suggestionId}`;

/** Where a suggestion stands. */
@Component({
  selector: 'app-suggestion-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tones[status()]">{{
    textKey() + '.states.' + status() | transloco
  }}</app-tag>`,
})
export class SuggestionState {
  readonly status = input.required<OwnTextState>();
  /** Where the texts about suggestions of this kind are. */
  readonly textKey = input.required<string>();
  protected readonly tones = TONES;
}

/** Who suggested something, and who rejected it and why. */
@Component({
  selector: 'app-suggestion-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepPersonPipe, TranslocoPipe, TextLangDirective],
  template: `
    @let by = suggestion();
    <dl class="fields">
      <dt>{{ textKey() + '.by' | transloco }}</dt>
      <dd>
        <bdi>{{ by.suggestedBy | iepPerson }}</bdi> · <bdi>{{ by.suggestedAt | appDate }}</bdi>
      </dd>
      @if (by.rejectCode; as code) {
        <dt>{{ 'iep.ownText.rejectReason' | transloco }}</dt>
        <dd>
          {{ 'iep.rejectCodes.' + code | transloco }} · <bdi>{{ by.decidedAt | appDate }}</bdi>
        </dd>
      } @else if (by.status === 'Rejected') {
        <dt>{{ textKey() + '.rejectedBy' | transloco }}</dt>
        <dd>
          <bdi>{{ by.decidedBy | iepPerson }}</bdi> · <bdi>{{ by.decidedAt | appDate }}</bdi>
          @if (by.reason) {
            <p class="text">
              <bdi>{{ by.reason }}</bdi>
            </p>
          }
        </dd>
      }
    </dl>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
        margin-block-end: 8px;
      }
    `,
  ],
})
export class SuggestionFacts {
  readonly suggestion = input.required<IepSuggestion>();
  readonly textKey = input.required<string>();
}

/** The decision of a Supervisor on a suggestion of whatever kind: to approve it after a question, or to reject it. */
@Component({
  selector: 'app-suggestion-decision',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatButton,
    MatFormField,
    MatInput,
    WaitsDirective,
  ],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (!waits()) {
      <!-- Somebody has decided. -->
    } @else if (place.opened()) {
      <form class="form" (submit)="$event.preventDefault(); reject()" novalidate>
        <p class="muted">{{ 'iep.services.actions.reject.hint' | transloco }}</p>
        <app-form-field
          [label]="'iep.services.actions.reject.reason' | transloco"
          [for]="'reason-' + itemId()"
          [hint]="'iep.actions.reasonHint' | transloco: { max }"
          [control]="reason"
        >
          <mat-form-field>
            <textarea
              matInput
              rows="3"
              dir="auto"
              [id]="'reason-' + itemId()"
              [formControl]="reason"
            ></textarea>
          </mat-form-field>
        </app-form-field>
        <div class="form-actions">
          <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" class="danger" [appWaits]="store.busy()">
            {{ 'iep.services.actions.reject.send' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <div class="actions">
        <button matButton="filled" type="button" [appWaits]="store.busy()" (click)="approve()">
          {{ textKey() + '.approve' | transloco }}
          <span class="cdk-visually-hidden">{{ name() }}</span>
        </button>
        <button matButton="outlined" type="button" (click)="open()">
          {{ 'iep.services.actions.reject.open' | transloco }}
          <span class="cdk-visually-hidden">{{ name() }}</span>
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .actions,
    .form,
    .alert {
      margin-block-start: 12px;
    }
    p {
      margin: 0 0 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    app-form-field {
      display: block;
      max-inline-size: 26rem;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class SuggestionDecision implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(IepStore);

  readonly suggestion = input.required<IepSuggestion>();
  /** Of what is suggested, for the question and for screen readers. */
  readonly name = input.required<string>();
  /** Keeps the ids of the page apart. */
  readonly itemId = input.required<string>();
  readonly textKey = input.required<string>();
  /** What the approval means, when it is not the same on every IEP. */
  readonly approvalKey = input<string>();
  /** The form closed: the focus goes back to the suggestion. */
  readonly closed = output<void>();

  protected readonly max = NOTE_MAX;
  protected readonly waits = computed(() => this.suggestion().status === 'Waiting');
  protected readonly error = signal<string | null>(null);
  protected readonly place = new FormInPlace<'reject'>(() => this.closed.emit());
  protected readonly reason = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(NOTE_MAX),
  });

  hasUnsavedChanges(): boolean {
    return this.waits() && !!this.place.opened() && this.reason.dirty;
  }

  protected open(): void {
    this.error.set(null);
    this.reason.reset();
    this.place.open('reject');
  }

  protected close(): void {
    this.error.set(null);
    this.place.close();
  }

  protected async approve(): Promise<void> {
    const { id } = this.suggestion();
    const sure = await this.confirm.ask({
      titleKey: `${this.textKey()}.approval.title`,
      messageKey: this.approvalKey() ?? `${this.textKey()}.approval.message`,
      params: { name: this.name() },
      acceptKey: `${this.textKey()}.approve`,
    });
    if (!sure) return;
    this.error.set(null);
    this.store.save((iep) => this.api.approveSuggestion(iep, id), {
      refused: (key) => this.error.set(key && this.adviceOn(key)),
      // One that somebody else approved is part of the IEP by now.
      stillShown: (iep) => isSuggested(iep, id),
    });
  }

  protected reject(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    const { id } = this.suggestion();
    this.error.set(null);
    this.store.save((iep) => this.api.rejectSuggestion(iep, id, this.reason.value.trim() || null), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canEdit && isSuggested(iep, id),
    });
  }

  /** The message about adding the same entry twice speaks of adding. Here there is a suggestion left to reject. */
  private adviceOn(key: string): string {
    return key === 'iep.errors.accommodations.already_added'
      ? 'iep.accommodations.suggestions.alreadyAdded'
      : key;
  }
}
