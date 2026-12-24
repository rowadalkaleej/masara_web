import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Signal,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { LiveConnection, LiveProblem } from '../data-access/live-connection';

/** Why a screen may be out of date: the connection, or its last reload, did not work. Call in an injection context. */
export function liveProblem(reloads: { behind: Signal<boolean> }): Signal<LiveProblem | null> {
  const live = inject(LiveConnection);
  return computed(() => live.problem() ?? (reloads.behind() ? 'down' : null));
}

/** Says quietly that what is shown may be out of date, for as long as it may be. Stays in sight while scrolling. */
@Component({
  selector: 'app-live-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton],
  // Takes the focus when the button that had it goes away.
  host: { tabindex: '-1' },
  template: `
    <div [class.notice]="problem()">
      <!-- Always there, so that screen readers tell what comes into it. -->
      <span role="status">
        @if (problem(); as p) {
          {{ 'conversations.live.' + p | transloco }}
        }
      </span>
      @if (problem() === 'elsewhere') {
        <button matButton type="button" (click)="resume()">
          {{ 'conversations.live.resume' | transloco }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      outline: none;
    }
    .notice {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin-block-end: 16px;
      padding: 8px 12px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface-muted);
      color: var(--color-text-muted);
      font-size: 13px;
    }
  `,
})
export class LiveNotice {
  private readonly live = inject(LiveConnection);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly problem = input.required<LiveProblem | null>();

  protected resume(): void {
    this.live.resume();
    this.host.focus({ preventScroll: true });
  }
}
