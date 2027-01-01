import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag, TextLangDirective } from '@shared';
import { ParentAnswer } from '../data-access/parent-item-models';
import { RatingRange, UnitName } from '../data-access/section-models';
import { DxNamePipe } from './diagnosis-ui';
import { ItemAnswer } from './item-answer';

/** What a guardian answered to a parent item, who and when, marked "for information only". */
@Component({
  selector: 'app-parent-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, ItemAnswer, Tag, TextLangDirective],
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
      <bdi>{{ a.answeredBy | dxName }}</bdi> · <bdi>{{ a.answeredAt | appDate: 'datetime' }}</bdi>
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
  readonly unit = input.required<UnitName | null>();
  readonly meanings = input<readonly RatingRange[]>([]);

  protected readonly item = computed(() => ({ ...this.answer(), unit: this.unit() }));
}
