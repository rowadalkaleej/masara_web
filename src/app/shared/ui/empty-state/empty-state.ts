import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Centered message for empty lists and searches with no results, with an optional action slot. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty">
      <i [class]="'pi ' + icon()" aria-hidden="true"></i>
      <p class="title">{{ title() }}</p>
      @if (message()) {
        <p class="message">{{ message() }}</p>
      }
      <ng-content />
    </div>
  `,
  styles: `
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding-block: 40px;
      text-align: center;
      color: var(--color-text-muted);
    }
    i {
      font-size: 28px;
      margin-block-end: 8px;
    }
    .title {
      margin: 0;
      font-weight: 600;
      color: var(--color-text);
    }
    .message {
      margin: 0;
    }
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly message = input<string>();
  readonly icon = input('pi-inbox');
}
