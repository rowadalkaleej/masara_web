import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective, Sentence } from '@shared';
import { StartRefusal } from '../data-access/start-refusal';
import { isolated } from './iep-ui';

/** Why a session does not start, and the way to the session that is in the way, for who may record that one. */
@Component({
  selector: 'app-start-refusal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, TextLangDirective, Sentence],
  template: `
    @let r = refusal();
    <div class="alert alert-danger" role="alert">
      <p>
        @if (student(); as name) {
          <strong
            ><bdi>{{ name }}</bdi></strong
          ><br />&ngsp;
        }
        <app-sentence [key]="r.key" [params]="{ room: roomOf(r) }" />
      </p>
      @if (r.runningSessionId; as id) {
        <a [routerLink]="['/iep/sessions', id]" [state]="from()">{{
          'iep.record.openRunning' | transloco
        }}</a>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .alert {
      display: block;
      margin: 0;
    }
    p {
      margin: 0;
    }
    a {
      display: inline-block;
      min-block-size: 44px;
      align-content: center;
      font-weight: 500;
    }
  `,
})
export class StartRefusalAlert {
  readonly refusal = input.required<StartRefusal>();
  /** Whom of a group it is about. */
  readonly student = input<string>();
  /** The state of the navigation to the other session. */
  readonly from = input<object>({});

  /** The sentence reads well without the name too. */
  protected readonly roomOf = ({ roomName }: StartRefusal): string =>
    roomName ? isolated(roomName) : '';
}
