import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { Sentence } from '@shared';
import { Iep, NOTE_MAX } from '../data-access/models';
import {
  IepReview,
  IepReviewGoal,
  REVIEW_DECISIONS,
  ReviewDecision,
} from '../data-access/review-models';
import { IepGoalPipe } from '../ui/iep-ui';
import { fillUntouched, textControl } from './controls';
import { FormFrame, HeldOnField, SectionForm, WrittenField, heldOnControl } from './section-form';

/** By the id of the goal. */
type Decisions = Readonly<Record<string, ReviewDecision>>;

/** Records a review, or corrects one: its day, a decision for each goal, and the recommendations. */
@Component({
  selector: 'app-review-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    FormFrame,
    HeldOnField,
    IepGoalPipe,
    MatRadioButton,
    MatRadioGroup,
    WrittenField,
    Sentence,
  ],
  template: `
    @let id = review()?.id ?? 'new';
    @let c = form.controls;
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-held-on-field
        [label]="'iep.reviews.reviewedOn' | transloco"
        [inputId]="'reviewed-on-' + id"
        [control]="c.reviewedOn"
      />
      <div class="decisions">
        <p class="name">{{ 'iep.reviews.decision' | transloco }}</p>
        <p class="muted">{{ 'iep.reviews.decisionHint' | transloco }}</p>
        @for (goal of goals(); track goal.id) {
          @let labelId = 'decision-' + id + '-' + goal.id;
          <div class="goal">
            <app-sentence [id]="labelId" [names]="goal | iepGoal" />
            <mat-radio-group
              [aria-labelledby]="labelId"
              [value]="c.decisions.value[goal.id]"
              (change)="decide(goal.id, $event.value)"
            >
              @for (decision of all; track decision) {
                <mat-radio-button [value]="decision">
                  {{ 'iep.reviews.decisions.' + decision | transloco }}
                </mat-radio-button>
              }
            </mat-radio-group>
            @if (sent() && !c.decisions.value[goal.id]) {
              <span class="error" role="alert">{{ 'validation.required' | transloco }}</span>
            }
          </div>
        }
      </div>
      <app-written-field
        [label]="'iep.reviews.recommendations' | transloco"
        [inputId]="'recommendations-' + id"
        [control]="c.recommendations"
        [max]="max"
        [required]="true"
        [rows]="4"
      />
    </app-form-frame>
  `,
  styles: `
    .decisions {
      display: grid;
      grid-column: 1 / -1;
      gap: 4px;
    }
    p {
      margin: 0;
    }
    .name {
      font-weight: 500;
      font-size: 13px;
    }
    .goal {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 16px;
      padding-block: 4px;
    }
    .goal app-sentence {
      flex: 0 1 16rem;
      overflow-wrap: anywhere;
    }
    mat-radio-group {
      display: flex;
      flex-wrap: wrap;
      gap: 0 8px;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
  `,
})
export class ReviewForm extends SectionForm {
  /** Null for a new one. */
  readonly review = input<IepReview | null>(null);

  protected readonly max = NOTE_MAX;
  protected readonly all = REVIEW_DECISIONS;
  /** Those that the review has. A new one is about those of the IEP, also one that somebody adds meanwhile. */
  protected readonly goals = computed<readonly IepReviewGoal[]>(() => {
    const review = this.review();
    if (review) return review.decisions.map((d) => d.goal);
    const iep = this.store.iep();
    return iep ? [...iep.academicServices, ...iep.skillServices] : [];
  });
  protected readonly form = new FormGroup({
    reviewedOn: heldOnControl('iep.errors.reviews.in_future', true),
    decisions: new FormControl<Decisions>(
      {},
      {
        nonNullable: true,
        validators: ({ value }) =>
          this.goals().every((g) => value[g.id]) ? null : { required: true },
      },
    ),
    recommendations: textControl(NOTE_MAX),
  });

  constructor() {
    super();
    effect(() => {
      const review = this.review();
      if (!review) return;
      const { reviewedOn, recommendations } = review;
      const decisions = Object.fromEntries(review.decisions.map((d) => [d.goal.id, d.decision]));
      untracked(() =>
        fillUntouched(this.form, { reviewedOn, decisions, recommendations }, [
          ['reviewedOn'],
          ['decisions'],
          ['recommendations'],
        ]),
      );
    });
    effect(() => {
      this.goals();
      untracked(() => this.form.controls.decisions.updateValueAndValidity());
    });
  }

  protected decide(goalId: string, decision: ReviewDecision): void {
    const control = this.form.controls.decisions;
    control.markAsDirty();
    control.setValue({ ...control.value, [goalId]: decision });
  }

  protected isNew(): boolean {
    return !this.review();
  }

  protected override mayStill(iep: Iep): boolean {
    const id = this.review()?.id;
    return id ? iep.reviews.items.some((r) => r.id === id && r.canChange) : iep.reviews.canRecord;
  }

  protected isThere(): boolean {
    return true;
  }

  protected send(iep: Iep): Observable<Iep> {
    const { reviewedOn, decisions, recommendations } = this.form.getRawValue();
    return this.api.saveReview(iep, this.review()?.id ?? null, {
      reviewedOn,
      decisions: this.goals().map(({ id }) => ({ goalId: id, decision: decisions[id] })),
      recommendations: recommendations.trim(),
    });
  }
}
