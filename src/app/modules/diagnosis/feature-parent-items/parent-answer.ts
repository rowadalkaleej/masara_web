import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag } from '@shared';
import { ParentAnswer } from '../data-access/parent-item-models';
import { BilingualText, RatingRange } from '../data-access/section-models';
import { ItemAnswer } from '../feature-section/item-answer';
import { DxNamePipe } from '../ui/diagnosis-ui';

/** What a guardian answered to a parent item, who and when, marked "for information only". */
@Component({
  selector: 'app-parent-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, ItemAnswer, Tag],
  template: `
    @let a = answer();
    <p class="line">
      <span>{{ 'diagnosis.parentItems.answerOf' | transloco }}:</span>
      <strong><app-item-answer [item]="item()" [meanings]="meanings()" /></strong>
      <app-tag>{{ 'diagnosis.parentItems.informationOnly' | transloco }}</app-tag>
    </p>
    @if (a.note) {
      <p class="note" dir="auto">{{ a.note }}</p>
    }
    <p class="muted">
      {{ a.answeredBy | dxName }} · <bdi>{{ a.answeredAt | appDate: 'datetime' }}</bdi>
    </p>
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 8px;
      padding-inline-start: 12px;
      border-inline-start: 2px solid var(--color-border-strong);
    }
    p {
      margin: 4px 0;
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    .note {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .muted {
      font-size: 12px;
    }
  `,
})
export class ParentAnswerText {
  readonly answer = input.required<ParentAnswer>();
  readonly unit = input.required<BilingualText | null>();
  readonly meanings = input<readonly RatingRange[]>([]);

  protected readonly item = computed(() => ({ ...this.answer(), unit: this.unit() }));
}
