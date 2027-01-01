import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

/**
 * Stands where a list, or the fields of a record or a form, comes when it is read for the first time. A screen reader hears that it
 * loads, and nothing of the bars. What only reads its content again keeps it, under a progress bar.
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <span class="cdk-visually-hidden" role="status">{{ 'common.loading' | transloco }}</span>
    <div [class]="kind()" aria-hidden="true">
      @for (line of lines(); track line) {
        <div class="line">
          <span class="bar"></span>
          <span class="bar"></span>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: block;
      block-size: 12px;
      border-radius: 4px;
      background: var(--color-neutral-soft);
      animation: pulse 1.6s ease-in-out infinite;
    }
    .list .line {
      display: grid;
      grid-template-columns: 1fr 3fr;
      gap: 24px;
      align-items: center;
      block-size: 44px;
      padding-inline: 16px;
      border-block-end: 1px solid var(--color-border);
    }
    .list .line:last-child {
      border: 0;
    }
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr));
      gap: 16px;
      padding: 16px;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      background: var(--color-surface);
    }
    .form .line {
      display: grid;
      gap: 8px;
    }
    .form .bar:first-child {
      inline-size: 8rem;
    }
    .form .bar:last-child {
      block-size: 40px;
    }
    @keyframes pulse {
      50% {
        opacity: 0.5;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bar {
        animation: none;
      }
    }
  `,
})
export class Skeleton {
  readonly kind = input.required<'list' | 'form'>();
  protected readonly lines = computed(() =>
    Array.from({ length: this.kind() === 'list' ? 5 : 6 }, (_, i) => i),
  );

  constructor() {
    const transloco = inject(TranslocoService);
    const announcer = inject(LiveAnnouncer);
    let isAnnouncing = false;
    // A screen reader does not read a status that comes together with its words. An answer that is there at once needs none.
    const timer = setTimeout(async () => {
      isAnnouncing = true;
      await announcer.announce(transloco.translate('common.loading'), 'polite', 3000);
      isAnnouncing = false;
    }, 500);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
      // The announcer waits a moment too, and would say it beside what has come meanwhile.
      if (isAnnouncing) void announcer.announce('');
    });
  }
}
