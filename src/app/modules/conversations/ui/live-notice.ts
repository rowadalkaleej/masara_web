import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { LiveProblem } from '../data-access/live-connection';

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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly problem = input.required<LiveProblem | null>();
  /** The person wants the live updates in this window. */
  readonly resumed = output<void>();

  protected resume(): void {
    this.resumed.emit();
    this.host.focus({ preventScroll: true });
  }
}
