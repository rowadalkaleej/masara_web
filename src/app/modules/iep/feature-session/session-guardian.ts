import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded, WaitsDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepSessionRecord } from '../data-access/session-models';
import { SessionRecordStore } from '../data-access/session-record.store';

/** For who decides it: whether the guardian reads this session, or why not, and the button that hides it from them or shows it again. */
@Component({
  selector: 'app-session-guardian',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed, MatButton, RouterLink, TranslocoPipe, WaitsDirective],
  template: `
    @let s = session();
    <section class="card">
      <h2 class="card-title">{{ 'iep.record.guardian.title' | transloco }}</h2>
      @if (state(); as state) {
        <p>
          <strong>{{ 'iep.record.guardian.' + state | transloco }}</strong>
        </p>
        @if (state === 'off' || state === 'cancelled') {
          <p>
            {{ 'iep.record.guardian.noEffect' | transloco }}
            <a [routerLink]="['/iep/ieps', s.iep.id]">{{ 'iep.record.toIep' | transloco }}</a>
          </p>
        } @else if (state !== 'ended' && state !== 'unfinished') {
          <p class="muted">{{ 'iep.record.guardian.what' | transloco }}</p>
        }
        @if (state !== 'ended' && state !== 'unfinished') {
          <!-- One button, so that the focus stays on it. -->
          <button
            matButton="outlined"
            type="button"
            [appWaits]="!!store.step()"
            (click)="store.setGuardianView(!s.isHiddenFromGuardian)"
          >
            {{ 'iep.record.guardian.' + (s.isHiddenFromGuardian ? 'show' : 'hide') | transloco }}
          </button>
        }
      } @else if (iep.failed()) {
        <app-load-failed (retry)="iep.reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0 0 8px;
    }
  `,
})
export class SessionGuardian {
  private readonly api = inject(IepApi);
  protected readonly store = inject(SessionRecordStore);

  readonly session = input.required<IepSessionRecord>();

  private readonly iepId = computed(() => this.session().iep.id);
  /** They read it while this page was open, so the part is on for the IEP. */
  private readonly wasRead = signal(false);
  /** Whether the IEP is not needed for `state`. */
  private readonly saysAll = computed(() => {
    const { isReadByGuardian, isHiddenFromGuardian, isUnfinished, notHeld } = this.session();
    return (
      isUnfinished ||
      isReadByGuardian ||
      (isHiddenFromGuardian && this.wasRead()) ||
      notHeld?.reason === 'IepEnded'
    );
  });
  protected readonly iep = Loaded.following(() =>
    this.saysAll() ? null : this.api.iep(this.iepId(), true),
  );
  /** What is in the way comes first when it is in the way of every session. Null while the IEP is not read. */
  protected readonly state = computed(() => {
    const { isReadByGuardian, isHiddenFromGuardian, isUnfinished, notHeld, status } =
      this.session();
    if (isUnfinished) return 'unfinished';
    if (notHeld?.reason === 'IepEnded') return 'ended';
    if (isReadByGuardian) return 'read';
    if (isHiddenFromGuardian && this.wasRead()) return 'hidden';
    const iep = this.iep.value();
    if (!iep) return null;
    const view = iep.guardianView;
    if (view?.isCancelledShown === false) return 'cancelled';
    if (!view?.parts.includes('SessionDetailsAndNotes')) return 'off';
    if (isHiddenFromGuardian) return 'hidden';
    return status === 'Complete' || status === 'NotHeld' ? 'read' : 'later';
  });

  constructor() {
    effect(() => {
      if (this.session().isReadByGuardian) this.wasRead.set(true);
    });
  }
}
