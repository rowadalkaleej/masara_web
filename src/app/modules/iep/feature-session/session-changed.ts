import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective, Sentence } from '@shared';
import { MovedOn, SessionRecordStore } from '../data-access/session-record.store';
import { IepSessionRecord, SessionObjective } from '../data-access/session-models';
import { lastActor, recordOf } from '../data-access/session-values';
import { IepPersonPipe, IepTextPipe, leadTo } from '../ui/iep-ui';
import { LostRecordText } from './lost-record';
import { RecordDifferences } from './record-differences';

/**
 * What somebody else did with the session while this page was open. When both changed the record, the person chooses between the two.
 * When it can no longer be recorded, it says why, and what is not saved.
 */
@Component({
  selector: 'app-session-changed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepPersonPipe,
    IepTextPipe,
    LostRecordText,
    MatButton,
    RecordDifferences,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (store.conflict(); as now) {
      <section class="card" role="alert">
        <h2 #title class="card-title" tabindex="-1">
          {{ 'iep.record.conflict.title' | transloco }}
        </h2>
        <p>
          @if (isMe(now)) {
            {{ 'iep.record.conflict.byYou' | transloco }}
          } @else {
            <app-sentence
              key="iep.record.conflict.by"
              [params]="{ name: (lastOf(now) | iepPerson) }"
            />&ngsp;
          }
          @if (now.status !== store.session()?.status) {
            &ngsp;<app-sentence
              [key]="'iep.record.moved.' + now.status"
              [params]="{ name: (lastOf(now) | iepPerson) }"
            />
          }
        </p>
        <app-record-differences
          [page]="store.record()"
          [other]="theirs()"
          [board]="objectives(now)"
          [sides]="[
            { labelKey: 'iep.record.conflict.here', record: store.record() },
            { labelKey: 'iep.record.conflict.there', record: theirs() },
          ]"
        />
        <div class="actions">
          <button matButton="outlined" type="button" (click)="store.choose('theirs')">
            {{ 'iep.record.conflict.takeTheirs' | transloco }}
          </button>
          <button matButton="outlined" type="button" (click)="store.choose('mine')">
            {{ 'iep.record.conflict.takeMine' | transloco }}
          </button>
        </div>
      </section>
    }
    @if (store.gone().length) {
      <section class="card gone" role="alert">
        <strong>{{ 'iep.record.questions.gone.title' | transloco }}</strong>
        <p>{{ 'iep.record.questions.gone.message' | transloco }}</p>
        <dl>
          @for (a of store.gone(); track $index) {
            <dt>
              <bdi>{{ a.question | iepText }}</bdi>
            </dt>
            <dd>
              <bdi>{{ a.text }}</bdi>
            </dd>
          }
        </dl>
        <button matButton="outlined" type="button" (click)="store.gone.set([])">
          {{ 'common.close' | transloco }}
        </button>
      </section>
    }
    @if (store.movedOn(); as moved) {
      @let s = moved.session;
      <section class="card" role="alert">
        <p><app-sentence [key]="key(moved)" [params]="{ name: (lastOf(s) | iepPerson) }" /></p>
        @if (moved.lost; as lost) {
          <app-lost-record [lost]="lost" />
        }
        <div class="actions">
          <button matButton="outlined" type="button" (click)="store.movedOn.set(null)">
            {{ 'common.close' | transloco }}
          </button>
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .card {
      margin-block-end: 16px;
    }
    p,
    dl {
      margin: 0 0 8px;
    }
    dt {
      font-weight: 500;
    }
    dd {
      margin: 0 0 8px;
      white-space: pre-wrap;
    }
    dl {
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class SessionChanged {
  private readonly auth = inject(AuthService);
  protected readonly store = inject(SessionRecordStore);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  protected readonly lastOf = lastActor;
  protected readonly theirs = computed(() => recordOf(this.store.conflict()!));
  /** Those of the session that the page had. One that the other has not is named all the same. */
  private readonly known = new Map<string, SessionObjective>();

  focus(): void {
    leadTo(this.title()?.nativeElement);
  }

  protected isMe(session: IepSessionRecord): boolean {
    return lastActor(session)?.id === this.auth.user()?.id;
  }

  protected objectives(session: IepSessionRecord): SessionObjective[] {
    for (const o of [...(this.store.session()?.board ?? []), ...session.board]) {
      this.known.set(o.objectiveId, o);
    }
    return [...this.known.values()];
  }

  protected key({ session, from }: MovedOn): string {
    const { status } = session;
    if (session.iep.status !== 'Active') return 'iep.record.moved.ended';
    if (status === 'Planned' && from === 'NotHeld') return 'iep.record.moved.setBack';
    const isSameStatus =
      status === from || (!session.canRecord && ['Draft', 'Incomplete'].includes(status));
    return `iep.record.moved.${isSameStatus ? 'notYours' : status}`;
  }
}
