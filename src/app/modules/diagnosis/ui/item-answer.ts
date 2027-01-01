import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, localText, TextLangDirective } from '@shared';
import { RatingRange, SectionItem } from '../data-access/section-models';

/** What a rating means, or null when the catalog has no meaning for it. */
export function meaningOf(meanings: readonly RatingRange[], rating: number): RatingRange | null {
  return meanings.find((m) => m.from <= rating && rating <= m.to) ?? null;
}

/** What a quantity item is measured against, and which way is better. */
@Component({
  selector: 'app-item-target',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, TextLangDirective],
  template: `
    @let i = item();
    {{ 'diagnosis.sections.items.target' | transloco }}
    <bdi dir="ltr">{{ i.target ?? '—' }}</bdi>&ngsp;<bdi>{{ unit() }}</bdi
    >&ngsp;
    @if (i.direction) {
      · {{ 'diagnosis.sections.items.directions.' + i.direction | transloco }}
    }
  `,
})
export class ItemTarget {
  private readonly language = inject(LanguageService);
  readonly item = input.required<Pick<SectionItem, 'unit' | 'target' | 'direction'>>();
  protected readonly unit = computed(() => localText(this.language.code(), this.item().unit));
}

/** The saved answer of a skill item, as its readers see it. */
@Component({
  selector: 'app-item-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, TextLangDirective],
  template: `
    @let i = item();
    @if (i.rating !== null) {
      <bdi dir="ltr">{{ i.rating }}</bdi>
      @if (outOf() !== null) {
        {{ 'diagnosis.sections.items.of' | transloco }} <bdi dir="ltr">{{ outOf() }}</bdi>
      }
      @if (meaning(); as m) {
        · <bdi>{{ m | localName }}</bdi>
      }
    } @else if (i.value !== null) {
      <bdi dir="ltr">{{ i.value }}</bdi>&ngsp;
      @if (outOf() !== null) {
        {{ 'diagnosis.sections.items.of' | transloco }} <bdi dir="ltr">{{ outOf() }}</bdi>&ngsp;
      }
      <bdi>{{ unit() }}</bdi>
    } @else if (i.answer !== null) {
      {{ 'diagnosis.sections.items.answers.' + i.answer | transloco }}
    } @else {
      <span class="muted">{{ 'diagnosis.sections.items.noAnswer' | transloco }}</span>
    }
  `,
})
export class ItemAnswer {
  private readonly language = inject(LanguageService);
  readonly item = input.required<Pick<SectionItem, 'rating' | 'value' | 'answer' | 'unit'>>();
  /** What the ratings mean, where the page has it. */
  readonly meanings = input<readonly RatingRange[]>([]);
  /** What a rating or a value was measured against, where the item itself does not say so. */
  readonly outOf = input<number | null>(null);
  protected readonly unit = computed(() => localText(this.language.code(), this.item().unit));
  protected readonly meaning = computed(() => {
    const { rating } = this.item();
    return rating === null ? null : meaningOf(this.meanings(), rating);
  });
}
