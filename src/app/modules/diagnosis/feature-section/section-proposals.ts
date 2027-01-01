import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, Tag, TextLangDirective } from '@shared';
import { SectionDetails, SectionItem } from '../data-access/section-models';
import { DecisionText } from './decision-text';
import { ItemAnswer, ItemTarget } from '../ui/item-answer';

/** The most urgent first, then those without a priority, each in the order of the section. */
function byPriority(items: readonly SectionItem[]): SectionItem[] {
  const place = (i: SectionItem) => (i.decision ?? i.proposal)?.priority ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort((a, b) => place(a) - place(b));
}

/**
 * What was proposed when the section was signed: a decision for each weak point, and the strengths to add to the IEP. A
 * weak point has none when it appeared later, because the line changed. Once the diagnosis is approved, what the
 * Supervisor confirmed comes first and the proposal stays under it.
 */
@Component({
  selector: 'app-section-proposals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    DecisionText,
    ItemAnswer,
    ItemTarget,
    Tag,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">
        {{ 'diagnosis.sections.proposals.' + (approved() ? 'decided' : 'title') | transloco }}
      </h2>
      <ul>
        @for (i of rows(); track i.id) {
          <li class="proposal">
            <div class="head">
              <span class="name"
                ><bdi>{{ i | localName }}</bdi></span
              >
              @if (i.isWeakPoint) {
                <app-tag tone="information">{{
                  'diagnosis.sections.weakPoints.one' | transloco
                }}</app-tag>
              } @else {
                <app-tag>{{ 'diagnosis.sections.proposals.strength' | transloco }}</app-tag>
              }
            </div>
            <p class="muted">
              <bdi>{{ i.skillArea | localName }}</bdi> ·
              <app-item-answer [item]="i" [meanings]="section().ratingMeanings" />
              @if (i.type === 'Quantity') {
                · <app-item-target [item]="i" />
              }
            </p>
            @if (i.decision; as d) {
              <app-decision-text
                class="confirmed"
                [decision]="d"
                byKey="diagnosis.sections.proposals.confirmedBy"
                [by]="d.confirmedBy"
                [at]="d.confirmedAt"
              />
            }
            @if (i.proposal; as p) {
              <app-decision-text
                class="proposed"
                [decision]="p"
                byKey="diagnosis.sections.proposals.by"
                [by]="p.proposedBy"
                [at]="p.proposedAt"
              />
            } @else {
              <p class="proposed">
                {{
                  'diagnosis.sections.proposals.' + (i.decision ? 'noneProposed' : 'none')
                    | transloco
                }}
              </p>
            }
          </li>
        } @empty {
          <li class="muted">{{ 'diagnosis.sections.proposals.empty' | transloco }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .proposal {
      padding-block: 12px;
    }
    .proposal + .proposal {
      border-block-start: 1px solid var(--color-border);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .name {
      flex: 1 1 12rem;
      min-inline-size: 0;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    p {
      margin: 4px 0;
    }
    .confirmed + .proposed {
      display: block;
      margin-block-start: 8px;
      padding-inline-start: 12px;
      border-inline-start: 2px solid var(--color-border);
    }
  `,
})
export class SectionProposals {
  readonly section = input.required<SectionDetails>();

  protected readonly approved = computed(() => this.section().diagnosisState === 'Approved');
  protected readonly rows = computed(() => {
    const { items } = this.section();
    return [
      ...byPriority(items.filter((i) => i.isWeakPoint)),
      ...byPriority(items.filter((i) => !i.isWeakPoint && (i.proposal || i.decision))),
    ];
  });
}
