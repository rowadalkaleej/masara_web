import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { SectionDetails, SectionItem } from '../data-access/section-models';
import { DxNamePipe } from '../ui/diagnosis-ui';
import { NoteText } from '../ui/note-fields';
import { ItemAnswer, ItemTarget } from './item-answer';

/** The most urgent first, then those without a priority, each in the order of the section. */
function byPriority(items: readonly SectionItem[]): SectionItem[] {
  const place = (i: SectionItem) => i.proposal?.priority ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort((a, b) => place(a) - place(b));
}

/**
 * What was proposed when the section was signed: a decision for each weak point, and the strengths to add to the IEP. A
 * weak point has none when it appeared later, because the line changed.
 */
@Component({
  selector: 'app-section-proposals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    LocalNamePipe,
    ItemAnswer,
    ItemTarget,
    NoteText,
    Tag,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.sections.proposals.title' | transloco }}</h2>
      <ul>
        @for (i of rows(); track i.id) {
          <li class="proposal">
            <div class="head">
              <span class="name">{{ i | localName }}</span>
              @if (i.isWeakPoint) {
                <app-tag tone="warning">{{
                  'diagnosis.sections.weakPoints.one' | transloco
                }}</app-tag>
              } @else {
                <app-tag tone="success">{{
                  'diagnosis.sections.proposals.strength' | transloco
                }}</app-tag>
              }
            </div>
            <p class="muted">
              {{ i.skillArea | localName }} ·
              <app-item-answer [item]="i" [meanings]="section().ratingMeanings" />
              @if (i.type === 'Quantity') {
                · <app-item-target [item]="i" />
              }
            </p>
            @if (i.proposal; as p) {
              <p>
                <strong>{{
                  'diagnosis.sections.proposals.decisions.' + p.decision | transloco
                }}</strong>
                @if (p.priority !== null) {
                  · {{ 'diagnosis.sections.proposals.priority' | transloco }}
                  <bdi dir="ltr">{{ p.priority }}</bdi>
                }
              </p>
              @if (p.note) {
                <app-note-text [note]="p.note" [isInternal]="p.isNoteInternal" />
              }
              <p class="muted">
                {{ 'diagnosis.sections.proposals.by' | transloco }} {{ p.proposedBy | dxName }} ·
                <bdi>{{ p.proposedAt | appDate: 'datetime' }}</bdi>
              </p>
            } @else {
              <p>{{ 'diagnosis.sections.proposals.none' | transloco }}</p>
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
  `,
})
export class SectionProposals {
  readonly section = input.required<SectionDetails>();

  protected readonly rows = computed(() => {
    const { items } = this.section();
    return [
      ...byPriority(items.filter((i) => i.isWeakPoint)),
      ...byPriority(items.filter((i) => !i.isWeakPoint && i.proposal)),
    ];
  });
}
