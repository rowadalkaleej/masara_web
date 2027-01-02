import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, Loaded, LoadFailed, WaitsDirective, Sentence } from '@shared';
import { NotificationService } from '@core';
import { IepApi } from '../data-access/iep.api';
import { IepSessionRecord } from '../data-access/session-models';
import { SessionRecordStore } from '../data-access/session-record.store';
import { FormInPlace } from '../feature-iep/form-in-place';
import { MemberSelect } from '../feature-iep/member-select';
import { IepIsolatedPipe, IepPersonPipe } from '../ui/iep-ui';

/** Sets who holds a Planned session in place of its provider, changes them or takes them off. The care team is read when it is needed. */
@Component({
  selector: 'app-substitute-part',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepIsolatedPipe,
    IepPersonPipe,
    LoadFailed,
    MatButton,
    MemberSelect,
    TranslocoPipe,
    WaitsDirective,
    Sentence,
  ],
  template: `
    @let s = session();
    <h3 #title tabindex="-1">{{ 'iep.record.substitute.title' | transloco }}</h3>
    <p class="muted">
      <app-sentence
        key="iep.record.substitute.hint"
        [params]="{ provider: (s.provider | iepPerson | iepIsolated) }"
      />
    </p>
    @if (place.opened()) {
      <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
        @if (iep.value(); as i) {
          <app-member-select
            [members]="i.careTeam"
            [except]="s.provider.id"
            [current]="s.substitute"
            inputId="substitute"
            [label]="'iep.record.substitute.who' | transloco"
            [control]="who"
          />
        } @else if (iep.failed()) {
          <app-load-failed (retry)="iep.reload()" />
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
        <div class="actions">
          <button matButton="outlined" type="button" [appWaits]="!!store.step()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button
            matButton="filled"
            type="submit"
            [appWaits]="!!store.step() || iep.loading()"
            [notNow]="iep.failed() && 'common.loadFailed'"
          >
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <div class="actions">
        <button matButton="outlined" type="button" [appWaits]="!!store.step()" (click)="open()">
          {{
            (s.substitute ? 'iep.record.substitute.change' : 'iep.record.substitute.set')
              | transloco
          }}
        </button>
        @if (s.substitute) {
          <button
            matButton="outlined"
            type="button"
            [appWaits]="!!store.step()"
            (click)="send(null)"
          >
            {{ 'iep.record.substitute.takeOff' | transloco }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    p {
      margin: 0 0 8px;
    }
    app-member-select {
      max-inline-size: 26rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 8px;
    }
  `,
})
export class SubstitutePart implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly notifications = inject(NotificationService);
  protected readonly store = inject(SessionRecordStore);

  readonly session = input.required<IepSessionRecord>();
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly place = new FormInPlace<'who'>(() => this.title().nativeElement.focus());
  /** For its care team. */
  protected readonly iep = new Loaded(() => this.api.iep(this.session().iep.id, true));
  protected readonly who = new FormControl<string | null>(null, Validators.required);

  hasUnsavedChanges(): boolean {
    return !!this.place.opened() && this.who.dirty;
  }

  protected open(): void {
    this.iep.reload();
    this.who.reset(this.session().substitute?.id ?? null);
    this.place.open('who');
  }

  protected close(): void {
    this.who.reset();
    this.place.close();
  }

  protected save(): void {
    this.who.markAsTouched();
    if (this.who.invalid) return;
    if (this.who.value === this.session().substitute?.id) this.close();
    else void this.send(this.who.value);
  }

  protected async send(userId: string | null): Promise<void> {
    if (!(await this.store.setSubstitute(userId))) return;
    this.notifications.success(
      userId ? 'iep.record.substitute.done' : 'iep.record.substitute.takenOff',
    );
    this.close();
  }
}
