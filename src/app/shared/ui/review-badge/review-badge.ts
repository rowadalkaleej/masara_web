import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '../tag/tag';

/** Says whether an entry was reviewed. It blocks nothing, and an organization can turn these badges off. */
@Component({
  selector: 'app-review-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `
    @if (shown()) {
      @if (reviewed()) {
        <app-tag tone="success">{{ 'definitions.review.reviewed' | transloco }}</app-tag>
      } @else {
        <app-tag tone="warning">{{ unreviewedKey() | transloco }}</app-tag>
      }
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class ReviewBadge {
  readonly reviewed = input(false);
  readonly unreviewedKey = input('definitions.review.notReviewed');
  protected readonly shown = inject(EffectiveSettingsService).showReviewBadges;
}
