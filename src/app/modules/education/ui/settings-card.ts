import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * A titled part of the branch scheduling settings, with its actions (`<button actions>`) at the end of the title row. When
 * its content could not be loaded it says so and offers to try again instead.
 */
@Component({
  selector: 'app-settings-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, TranslocoPipe],
  template: `
    <section class="card" [attr.aria-label]="title()">
      <div class="head">
        <h2 tabindex="-1" data-after-removal="title">{{ title() }}</h2>
        <ng-content select="[actions]" />
      </div>
      @if (failed()) {
        <div class="alert alert-danger" role="alert">{{ failedText() }}</div>
        <button matButton="outlined" type="button" (click)="retry.emit()">
          {{ 'education.scheduling.retry' | transloco }}
        </button>
      } @else {
        <ng-content />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      /* The card draws the frame of a table inside it (design rules §1.2). */
      --data-table-border: 0;
      --data-table-radius: 0;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      /* Design rules §2.4: 52 px and a line of 1 px under it, from edge to edge of the card. */
      min-block-size: 53px;
      margin-block: -16px 16px;
      margin-inline: -16px;
      padding-block: 4px;
      padding-inline: 16px;
      border-block-end: 1px solid var(--color-border);
    }
    h2 {
      margin: 0;
      font-size: 17px;
      line-height: 24px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
  `,
})
export class SettingsCard {
  readonly title = input.required<string>();
  readonly failed = input(false);
  readonly failedText = input.required<string>();
  readonly retry = output<void>();
}
