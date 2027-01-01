import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag, TextLangDirective, Sentence } from '@shared';
import { IepSessionRecord } from '../data-access/session-models';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe } from '../ui/iep-ui';
import { ResultText } from '../ui/result-text';
import { IepMinutesPipe } from '../ui/service-text';
import { IepHeldApartPipe } from '../ui/session-text';
import { ObjectiveWording } from './objective-wording';
import { QuestionList } from './session-questions';

/** What was recorded in a session, to read. */
@Component({
  selector: 'app-session-record-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepHeldApartPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    ObjectiveWording,
    QuestionList,
    ResultText,
    Tag,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let s = session();
    <section class="card">
      <h2 class="card-title">{{ 'iep.record.results' | transloco }}</h2>
      @for (o of worked(); track o.objectiveId) {
        <div class="result">
          @if (o.isFollowUpCheck) {
            <app-tag>{{ 'iep.objectives.check.done' | transloco }}</app-tag>
          }
          <app-objective-wording [objective]="o" />
          <app-result-text [value]="o.result" [objective]="o" />
        </div>
      } @empty {
        <p class="muted">{{ 'iep.record.noResults' | transloco }}</p>
      }
    </section>
    @if (s.questions.length) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.record.questions.title' | transloco }}</h2>
        <app-question-list [session]="s" />
      </section>
    }
    <section class="card">
      <h2 class="card-title">{{ 'iep.record.about' | transloco }}</h2>
      <dl class="fields">
        <dt>{{ 'iep.record.heldDate' | transloco }}</dt>
        <dd>
          <bdi>{{ s.heldDate | appDate }}</bdi>
          @if (s | iepHeldApart; as apart) {
            <div>{{ apart }}</div>
          }
        </dd>
        <dt>{{ 'iep.record.actualMinutes' | transloco }}</dt>
        <dd>
          @if (s.actualMinutes) {
            {{ s.actualMinutes | iepMinutes }}
          } @else {
            —
          }
        </dd>
        @if (s.sessionNote) {
          <dt>{{ 'iep.record.sessionNote' | transloco }}</dt>
          <dd class="text">
            <bdi>{{ s.sessionNote }}</bdi>
          </dd>
        }
        @if (s.internalNote) {
          <dt>{{ 'iep.record.internalNote' | transloco }}</dt>
          <dd>
            <p class="text">
              <bdi>{{ s.internalNote }}</bdi>
            </p>
            <span class="muted">{{ 'iep.record.internalNoteHint' | transloco }}</span>
          </dd>
        }
        @for (act of acts(); track act.key) {
          <dt>{{ 'iep.record.' + act.key | transloco }}</dt>
          <dd>
            <app-sentence
              key="iep.record.byAt"
              [params]="{
                name: (act.by | iepPerson | iepIsolated),
                at: (act.at | appDate: 'datetime' | iepIsolated),
              }"
            />
          </dd>
        }
      </dl>
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      .result + .result {
        margin-block-start: 12px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class SessionRecordView {
  readonly session = input.required<IepSessionRecord>();

  protected readonly worked = computed(() => this.session().board.filter((o) => o.result));
  protected readonly acts = computed(() => {
    const { signedBy, signedAt, completedBy, completedAt } = this.session();
    return [
      { key: 'signed', by: signedBy, at: signedAt },
      { key: 'completedBy', by: completedBy, at: completedAt },
    ].filter(({ by }) => !!by);
  });
}
