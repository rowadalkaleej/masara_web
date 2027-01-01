import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective } from '@shared';
import { RatingRange, SectionItem } from '../data-access/section-models';
import { ItemAnswer } from './item-answer';

export const HIGHEST_RATING = 10;

/** Whether an item was measured differently when it got its earlier result: a value of then does not compare by itself. */
export function isMeasuredDifferently({ earlier: e, ...i }: SectionItem): boolean {
  return (
    !!e &&
    (e.type !== i.type ||
      e.unit?.ar !== i.unit?.ar ||
      e.unit?.en !== i.unit?.en ||
      e.target !== i.target ||
      e.direction !== i.direction)
  );
}

/** The result an item had in the diagnosis that this one was copied from, with what it was measured against if that differs. */
@Component({
  selector: 'app-earlier-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, ItemAnswer, TextLangDirective],
  template: `
    @if (item().earlier; as e) {
      {{ 'diagnosis.sections.items.earlier' | transloco }} (<bdi>{{ e.date | appDate }}</bdi
      >): <app-item-answer [item]="e" [meanings]="meanings() ?? []" [outOf]="outOf()" />
      @if (e.value !== null && e.direction && e.direction !== item().direction) {
        · {{ 'diagnosis.sections.items.directions.' + e.direction | transloco }}
      }
      @if (e.isWeakPoint) {
        · {{ 'diagnosis.sections.items.earlierWeakPoint' | transloco }}
      }
    }
  `,
})
export class EarlierResultText {
  readonly item = input.required<SectionItem>();
  /** The wording of the scale at that time, not the section's own. */
  readonly meanings = input.required<readonly RatingRange[] | null>();
  protected readonly outOf = computed(() => {
    const { earlier } = this.item();
    if (!earlier || !isMeasuredDifferently(this.item())) return null;
    return earlier.type === 'Rating' ? HIGHEST_RATING : earlier.target;
  });
}
