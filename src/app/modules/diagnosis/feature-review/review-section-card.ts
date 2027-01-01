import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormRecord, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, LocalNamePipe, Tag, TextLangDirective } from '@shared';
import { ReviewSection } from '../data-access/review-models';
import { ItemAnswer, ItemTarget } from '../ui/item-answer';
import { ProposalFields } from '../ui/proposal-fields';
import { ProposalForm } from '../ui/item-forms';
import { DX_STYLES, DxNamePipe } from '../ui/diagnosis-ui';
import { CHOICE_STYLES } from '../ui/section-ui';
import { confirmable, decisionsFor, needsPriority, reasonToChoose } from './review-form';

/** One section in the review: who signed it, and its proposed decisions to confirm or change. */
@Component({
  selector: 'app-review-section-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    FormField,
    ItemAnswer,
    ItemTarget,
    ProposalFields,
    Tag,
    TextLangDirective,
  ],
  template: `
    @let s = section();
    <section class="card">
      <div class="head">
        <h2 class="card-title">
          <bdi>{{ s.discipline | localName }}</bdi>
        </h2>
        @if (s.isFromOutsideReport) {
          <app-tag>{{ 'diagnosis.sections.outside.mark' | transloco }}</app-tag>
        }
      </div>
      <p class="muted">
        {{ 'diagnosis.sections.signedBy' | transloco }} <bdi>{{ s.signedBy | dxName }}</bdi> ·
        <bdi>{{ s.signedAt | appDate: 'datetime' }}</bdi> ·
        <!-- A new tab: what was chosen here stays. -->
        <a [routerLink]="['/diagnosis/sections', s.sectionId]" target="_blank"
          >{{ 'diagnosis.approval.readSection' | transloco }}
          <span class="cdk-visually-hidden"
            ><bdi>{{ s.discipline | localName }}</bdi></span
          ></a
        >
      </p>
      @if (s.strengths || s.needs) {
        <dl class="fields">
          <dt>{{ 'diagnosis.sections.strengths' | transloco }}</dt>
          <dd class="text" [attr.dir]="s.strengths ? 'auto' : null">{{ s.strengths || '—' }}</dd>
          <dt>{{ 'diagnosis.sections.needs' | transloco }}</dt>
          <dd class="text" [attr.dir]="s.needs ? 'auto' : null">{{ s.needs || '—' }}</dd>
        </dl>
      }
      @for (i of s.items; track i.itemId) {
        @let f = decisions().controls[i.itemId]!;
        <div class="row" [formGroup]="f" [attr.data-item]="i.itemId">
          <div class="head">
            <h3 [id]="'review-' + i.itemId">
              <bdi>{{ i | localName }}</bdi>
            </h3>
            @if (i.isWeakPoint) {
              <app-tag tone="information">{{
                'diagnosis.sections.weakPoints.one' | transloco
              }}</app-tag>
            } @else {
              <app-tag>{{
                (i.isStrength
                  ? 'diagnosis.sections.proposals.strength'
                  : 'diagnosis.sections.items.aboveAge'
                ) | transloco
              }}</app-tag>
            }
          </div>
          <p class="muted">
            <bdi>{{ i.skillArea | localName }}</bdi> · <app-item-answer [item]="i" />
            @if (i.type === 'Quantity') {
              · <app-item-target [item]="i" />
            }
          </p>
          @if (i.proposal; as p) {
            <p class="muted">
              {{ 'diagnosis.sections.proposals.by' | transloco }}
              <bdi>{{ p.proposedBy | dxName }}</bdi> ·
              <bdi>{{ p.proposedAt | appDate: 'datetime' }}</bdi> ·
              <strong>{{
                'diagnosis.sections.proposals.decisions.' + p.decision | transloco
              }}</strong>
              @if (p.priority !== null) {
                · {{ 'diagnosis.sections.proposals.priority' | transloco }}
                <bdi dir="ltr">{{ p.priority }}</bdi>
              }
            </p>
          }
          @if (!confirmable(i)) {
            <p class="alert alert-warning mark">
              {{ 'diagnosis.approval.' + reasonToChoose(i) | transloco }}
            </p>
          }
          <app-form-field
            [label]="'diagnosis.approval.decision' | transloco"
            [for]="'decision-' + i.itemId"
            [required]="true"
            [control]="f.controls.decision"
          >
            <div
              class="choices decisions"
              role="radiogroup"
              aria-required="true"
              [id]="'decision-' + i.itemId"
              [attr.aria-labelledby]="'decision-' + i.itemId + '-label review-' + i.itemId"
            >
              @for (d of decisionsFor(i); track d) {
                <label>
                  <input
                    type="radio"
                    formControlName="decision"
                    [value]="d"
                    [attr.name]="'decision-' + i.itemId"
                  />
                  <span>{{ 'diagnosis.sections.proposals.decisions.' + d | transloco }}</span>
                </label>
              }
            </div>
          </app-form-field>
          <app-proposal-fields
            [item]="{ id: i.itemId, nameAr: i.nameAr, nameEn: i.nameEn }"
            [form]="f"
            [required]="needsPriority(i, f)"
          />
        </div>
      } @empty {
        <p class="muted row">{{ 'diagnosis.approval.nothingToDecide' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    DX_STYLES,
    CHOICE_STYLES,
    `
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .card-title {
        margin: 0;
      }
      h3 {
        flex: 1 1 12rem;
        min-inline-size: 0;
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      p {
        margin: 4px 0;
      }
      .fields {
        margin-block: 12px;
      }
      .row {
        padding-block: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .row:last-child {
        padding-block-end: 0;
      }
      .mark {
        margin-block: 8px;
      }
      .choices {
        margin-block-start: 0;
      }
      .decisions span {
        padding-inline: 12px;
      }
    `,
  ],
})
export class ReviewSectionCard {
  readonly section = input.required<ReviewSection>();
  readonly decisions = input.required<FormRecord<ProposalForm>>();

  protected readonly confirmable = confirmable;
  protected readonly reasonToChoose = reasonToChoose;
  protected readonly decisionsFor = decisionsFor;
  protected readonly needsPriority = needsPriority;
}
