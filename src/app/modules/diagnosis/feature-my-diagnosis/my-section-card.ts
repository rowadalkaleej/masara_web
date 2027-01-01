import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, localText, TextLangDirective } from '@shared';
import { GuardianSection, GuardianSectionItem } from '../data-access/guardian-models';
import { BilingualText, RatingRange } from '../data-access/section-models';
import { ItemAnswer, ItemTarget, meaningOf } from '../ui/item-answer';
import { isAnswered } from '../ui/item-forms';
import { DX_STYLES } from '../ui/diagnosis-ui';
import { wholePercent } from '../ui/section-ui';

const TEXTS = ['strengths', 'needs', 'observations'] as const;
/** More skills than this start folded, so that a long checklist does not fill a phone. */
const UNFOLDED = 10;

/**
 * One section of an approved educational diagnosis for the guardian: what the team wrote, the percentages, the weak
 * points with what the school decided for each, and the other skills. Items without an answer or a note say nothing, so
 * they are left out.
 */
@Component({
  selector: 'app-my-section-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    AppDatePipe,
    ItemAnswer,
    ItemTarget,
    LocalNamePipe,
    TextLangDirective,
  ],
  template: `
    @let s = section();
    <section class="card">
      <h2 class="card-title">
        <bdi>{{ s.discipline | localName }}</bdi>
      </h2>
      @for (t of texts; track t) {
        @if (s[t]; as text) {
          <h3>{{ 'diagnosis.sections.' + t | transloco }}</h3>
          <p class="text" dir="auto">{{ text }}</p>
        }
      }
      @if (s.note) {
        <h3>{{ 'diagnosis.sections.note.label' | transloco }}</h3>
        <p class="text" dir="auto">{{ s.note }}</p>
      }
      @if (weakPoints().length) {
        <h3>{{ 'diagnosis.sections.weakPoints.title' | transloco }}</h3>
        <ul class="weak-points">
          <ng-container *ngTemplateOutlet="rows; context: { $implicit: weakPoints() }" />
        </ul>
      }
      @if (others().length) {
        <details class="other-skills" [open]="others().length <= unfolded">
          <summary>
            {{ 'diagnosis.myDiagnosis.otherSkills' | transloco }}
            <bdi dir="ltr">({{ others().length }})</bdi>
          </summary>
          <ul>
            <ng-container *ngTemplateOutlet="rows; context: { $implicit: others() }" />
          </ul>
        </details>
      }
      @if (s.skillAreas.length) {
        <h3>{{ 'diagnosis.sections.checklists.skillAreas' | transloco }}</h3>
        <dl class="percentages">
          @for (a of s.skillAreas; track a.skillArea.id) {
            <div>
              <dt>
                <bdi>{{ a.skillArea | localName }}</bdi>
              </dt>
              <dd>
                <ng-container *ngTemplateOutlet="percent; context: { $implicit: a.percentage }" />
              </dd>
            </div>
          }
        </dl>
      }
      @for (c of s.checklists; track $index) {
        <h3>
          <bdi>{{ text(c.name) }}</bdi>
        </h3>
        <dl class="percentages">
          @for (part of c.sections; track $index) {
            <div>
              <dt>
                <bdi>{{ text(part.name) }}</bdi>
              </dt>
              <dd>
                <ng-container
                  *ngTemplateOutlet="percent; context: { $implicit: part.percentage }"
                />
              </dd>
            </div>
          }
        </dl>
      }
      @if (s.tools.length) {
        <h3>{{ 'diagnosis.sections.tools.title' | transloco }}</h3>
        <ul>
          @for (t of s.tools; track $index) {
            <li>
              <span class="name"
                ><bdi>{{ t.tool | localName }}</bdi></span
              >
              · <bdi>{{ t.appliedOn | appDate }}</bdi>
              @for (score of t.scores; track $index) {
                <div>
                  <bdi>{{ score.name }}</bdi>: <bdi>{{ score.value }}</bdi>
                </div>
              }
            </li>
          }
        </ul>
      }
    </section>

    <ng-template #rows let-items>
      @for (i of $any(items); track i.id) {
        <li>
          <span class="name"
            ><bdi>{{ i | localName }}</bdi></span
          >
          <div class="score">
            @if (i.rating !== null) {
              {{ 'diagnosis.myDiagnosis.outOfTen' | transloco: { rating: i.rating } }}
              @if (meaning(i.rating); as m) {
                · <bdi>{{ m | localName }}</bdi>
              }
            } @else {
              <app-item-answer [item]="i" />
            }
          </div>
          @if (i.type === 'Quantity' && i.target !== null) {
            <div class="muted"><app-item-target [item]="i" /></div>
          }
          @if (i.note) {
            <p class="text" dir="auto">{{ i.note }}</p>
          }
          @if (i.decision) {
            <div class="decision">
              {{ 'diagnosis.myDiagnosis.decisions.' + i.decision | transloco }}
              @if (i.decisionNote) {
                <p class="text" dir="auto">{{ i.decisionNote }}</p>
              }
            </div>
          }
        </li>
      }
    </ng-template>

    <ng-template #percent let-value>
      @if (value === null) {
        <span class="muted">{{ 'diagnosis.sections.checklists.nothingToCount' | transloco }}</span>
      } @else {
        <bdi dir="ltr" class="number">{{ whole(value) }}</bdi>
      }
    </ng-template>
  `,
  styles: [
    DX_STYLES,
    `
      h3,
      summary {
        margin: 16px 0 4px;
        font-size: 14px;
        font-weight: 700;
        color: var(--color-primary-ink);
        overflow-wrap: anywhere;
      }
      summary {
        padding-block: 8px;
        cursor: pointer;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        padding-block: 12px;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      .name {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .score,
      .decision {
        margin-block-start: 4px;
      }
      .decision {
        padding-inline-start: 12px;
        border-inline-start: 2px solid var(--color-border);
      }
      .percentages {
        margin: 0;
      }
      .percentages > div {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding-block: 8px;
        border-block-end: 1px solid var(--color-border);
      }
      .percentages dt {
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      .percentages dd {
        flex: none;
      }
      .number {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
    `,
  ],
})
export class MySectionCard {
  private readonly language = inject(LanguageService);

  readonly section = input.required<GuardianSection>();

  protected readonly texts = TEXTS;
  protected readonly unfolded = UNFOLDED;
  protected readonly whole = wholePercent;
  protected readonly weakPoints = computed(() => this.section().items.filter((i) => i.isWeakPoint));
  protected readonly others = computed(() =>
    this.section().items.filter((i) => !i.isWeakPoint && saysSomething(i)),
  );

  protected text(name: BilingualText): string {
    return localText(this.language.code(), name);
  }

  protected meaning(rating: number): RatingRange | null {
    return meaningOf(this.section().ratingMeanings, rating);
  }
}

function saysSomething(item: GuardianSectionItem): boolean {
  return isAnswered(item) || !!item.note || !!item.decision;
}
