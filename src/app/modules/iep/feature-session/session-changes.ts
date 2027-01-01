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
import { AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  Tag,
  TagTone,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { IepSessionRecord, SessionChange } from '../data-access/session-models';
import { SessionRecordStore } from '../data-access/session-record.store';
import { recordKept } from '../data-access/session-values';
import { textControl } from '../feature-iep/controls';
import { FormInPlace } from '../feature-iep/form-in-place';
import { WrittenField } from '../feature-iep/section-form';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe } from '../ui/iep-ui';
import { RecordDifferences, beforeAndAfter } from './record-differences';

/** Who made or proposed a change of a session and when, why, and only what differs, with the old value beside the new one. */
@Component({
  selector: 'app-change-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepIsolatedPipe,
    IepPersonPipe,
    RecordDifferences,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let c = change();
    <p class="muted">
      <app-sentence
        [key]="'iep.record.changes.' + (c.status === 'Applied' ? 'madeBy' : 'proposedBy')"
        [params]="{
          name: (c.by | iepPerson | iepIsolated),
          at: (c.at | appDate: 'datetime' | iepIsolated),
        }"
      />
    </p>
    <p>
      {{ 'iep.actions.reason' | transloco }}: <bdi class="text">{{ c.reason }}</bdi>
    </p>
    <app-record-differences
      [page]="after()"
      [other]="before()"
      [board]="named()"
      [sides]="sides()"
      [withLoose]="false"
    />
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 4px;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class ChangeText {
  readonly change = input.required<
    Pick<SessionChange, 'by' | 'at' | 'reason' | 'before' | 'after'> &
      Partial<Pick<SessionChange, 'status'>>
  >();

  protected readonly before = computed(() => recordKept(this.change().before));
  protected readonly after = computed(() => recordKept(this.change().after));
  protected readonly sides = computed(() => beforeAndAfter(this.before(), this.after()));
  /** The change names its objectives itself: one can be gone from the board. */
  protected readonly named = computed(() => [
    ...this.change().before.results,
    ...this.change().after.results,
  ]);
}

/** The change that waits, on top of the page. Whoever may decides on it here, and everybody else reads that the old values still count. */
@Component({
  selector: 'app-waiting-change',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChangeText, MatButton, TranslocoPipe, WrittenField, WaitsDirective],
  template: `
    @let c = change();
    <section class="card waiting">
      <h2 #title class="card-title" tabindex="-1">
        {{
          (session().canDecide ? 'iep.record.changes.decide' : 'iep.record.changes.waits')
            | transloco
        }}
      </h2>
      <p>
        {{ (isOwn() ? 'iep.record.changes.yours' : 'iep.record.changes.oldCounts') | transloco }}
      </p>
      <app-change-text [change]="c" />
      @if (session().canDecide) {
        @if (place.opened()) {
          <form class="form" (submit)="$event.preventDefault(); reject()" novalidate>
            <app-written-field
              [label]="'iep.record.changes.rejectReason' | transloco"
              inputId="reject-reason"
              [control]="reason"
              [max]="max"
              [required]="true"
            />
            <div class="actions">
              <button
                matButton="outlined"
                type="button"
                [appWaits]="!!store.step()"
                (click)="close()"
              >
                {{ 'common.cancel' | transloco }}
              </button>
              <button matButton="filled" type="submit" [appWaits]="!!store.step()">
                {{ 'iep.record.changes.sendRejection' | transloco }}
              </button>
            </div>
          </form>
        } @else {
          <div class="actions">
            <button matButton="filled" type="button" [appWaits]="!!store.step()" (click)="accept()">
              {{ 'iep.record.changes.accept' | transloco }}
            </button>
            <button
              matButton="outlined"
              type="button"
              [appWaits]="!!store.step()"
              (click)="place.open('reason')"
            >
              {{ 'iep.record.changes.reject' | transloco }}
            </button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .waiting {
      border-inline-start: 4px solid var(--color-gold);
    }
    p {
      margin: 0 0 8px;
    }
    .form {
      margin-block-start: 12px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 12px;
    }
  `,
})
export class WaitingChange implements HasUnsavedChanges {
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  protected readonly store = inject(SessionRecordStore);

  readonly session = input.required<IepSessionRecord>();
  readonly change = input.required<SessionChange>();
  /** It was accepted or rejected, and is gone from here. */
  readonly decided = output<void>();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly place = new FormInPlace<'reason'>(() => this.title().nativeElement.focus());
  protected readonly max = NOTE_MAX;
  protected readonly reason = textControl(NOTE_MAX);
  protected readonly isOwn = computed(() => this.change().by.id === this.auth.user()?.id);

  hasUnsavedChanges(): boolean {
    return !!this.place.opened() && this.reason.dirty;
  }

  protected close(): void {
    this.reason.reset();
    this.place.close();
  }

  protected async accept(): Promise<void> {
    if (await this.store.accept(this.change().id)) this.tell('iep.record.changes.accepted');
  }

  protected async reject(): Promise<void> {
    this.reason.markAsTouched();
    if (this.reason.invalid) return;
    if (await this.store.reject(this.change().id, this.reason.value.trim())) {
      this.tell('iep.record.changes.rejected');
    }
  }

  private tell(key: string): void {
    this.notifications.success(key);
    this.decided.emit();
  }
}

const TONES: Record<SessionChange['status'], TagTone> = {
  Waiting: 'waiting',
  Accepted: 'success',
  Applied: 'information',
  Rejected: 'problem',
};

/** What became of the changes that nobody has to decide on any more. Closed at first. */
@Component({
  selector: 'app-past-changes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    ChangeText,
    IepIsolatedPipe,
    IepPersonPipe,
    Tag,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <section class="card">
      <details>
        <summary>
          {{ 'iep.record.changes.past' | transloco: { n: changes().length } }}
        </summary>
        <ol>
          @for (c of changes(); track c.id) {
            <li>
              <app-tag [tone]="tones[c.status]">{{
                'iep.record.changes.outcomes.' + c.status | transloco
              }}</app-tag>
              <app-change-text [change]="c" />
              @if (c.decidedAt; as at) {
                <p class="muted">
                  @if (c.decidedBy) {
                    <app-sentence
                      key="iep.record.changes.decidedBy"
                      [params]="{
                        name: (c.decidedBy | iepPerson | iepIsolated),
                        at: (at | appDate: 'datetime' | iepIsolated),
                      }"
                    />
                  } @else {
                    {{ 'iep.history.bySystem' | transloco }} ·
                    <bdi>{{ at | appDate: 'datetime' }}</bdi>
                  }
                </p>
              }
              @if (c.rejectReason) {
                <p>
                  {{ 'iep.record.changes.rejectReason' | transloco }}:
                  <bdi class="text">{{ c.rejectReason }}</bdi>
                </p>
              } @else if (c.rejectCode) {
                <p>
                  {{ 'iep.record.changes.rejectReason' | transloco }}:
                  {{ 'iep.rejectCodes.' + c.rejectCode | transloco }}
                </p>
              }
            </li>
          }
        </ol>
      </details>
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      summary {
        min-block-size: 44px;
        align-content: center;
        font-weight: 700;
        color: var(--color-primary-ink);
        cursor: pointer;
      }
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: grid;
        justify-items: start;
        gap: 4px;
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      app-change-text {
        inline-size: 100%;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class PastChanges {
  readonly changes = input.required<readonly SessionChange[]>();
  protected readonly tones = TONES;
}
