import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, SectionTitle, TextLangDirective, Sentence } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { Iep } from '../data-access/models';
import { IepReview } from '../data-access/review-models';
import { IEP_ITEM_STYLES, IEP_STYLES, IepGoalPipe, IepPersonPipe } from '../ui/iep-ui';
import { AttachedFile } from './attached-file';
import { FormInPlace } from './form-in-place';
import { REVIEWS_TITLE } from './iep-titles';
import { placeLeader } from './place-list';
import { reDiagnosisOpener } from './re-diagnosis';
import { ReviewForm } from './review-form';
import { ReviewViews } from './review-views';
import { SectionEntry } from './section-card';

/** One review: what it says, its file and the views of the care team. An earlier one is folded to one line. */
@Component({
  selector: 'app-review-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    AttachedFile,
    IepGoalPipe,
    IepPersonPipe,
    ReviewForm,
    ReviewViews,
    SectionEntry,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let r = review();
    <app-section-entry
      #item
      [entryId]="r.id"
      [name]="r.reviewedOn | appDate"
      [canEdit]="r.canChange"
      [(isOpen)]="isOpen"
      removeKey="iep.reviews.remove"
      [remove]="remove"
      [isThere]="isThere"
      (removed)="removed.emit()"
    >
      <span mark class="muted"
        >· <bdi>{{ r.recordedBy | iepPerson }}</bdi></span
      >
      <ng-template #editor><app-review-form [review]="r" (closed)="item.close()" /></ng-template>
      <h3>{{ 'iep.reviews.decision' | transloco }}</h3>
      <dl class="fields">
        @for (d of r.decisions; track d.goal.id) {
          <dt>
            <app-sentence [names]="d.goal | iepGoal" />
          </dt>
          <dd>{{ 'iep.reviews.decisions.' + d.decision | transloco }}</dd>
        }
      </dl>
      <dl class="fields part">
        <dt>{{ 'iep.reviews.recommendations' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ r.recommendations }}</bdi>
        </dd>
        <dt>{{ 'iep.reviews.recordedBy' | transloco }}</dt>
        <dd>
          <bdi>{{ r.recordedBy | iepPerson }}</bdi> · <bdi>{{ r.recordedAt | appDate }}</bdi>
        </dd>
        @if (r.correctedBy) {
          <dt>{{ 'iep.reviews.correctedBy' | transloco }}</dt>
          <dd>
            <bdi>{{ r.correctedBy | iepPerson }}</bdi> · <bdi>{{ r.correctedAt | appDate }}</bdi>
          </dd>
        }
      </dl>
      @if (r.file || r.earlierFiles?.length || r.canChange) {
        <app-attached-file
          class="part"
          kind="reviewFile"
          [iepId]="iepId()"
          [of]="r.id"
          [file]="r.file"
          [earlier]="r.earlierFiles"
          [canEdit]="r.canChange"
          [stillShown]="mayStillChange"
        />
      }
      <app-review-views class="part" [review]="r" />
    </app-section-entry>
  `,
  styles: [
    IEP_STYLES,
    IEP_ITEM_STYLES,
    `
      :host {
        padding-block: 0;
      }
      .part {
        margin-block-start: 16px;
      }
      app-attached-file {
        display: block;
      }
      [mark] {
        font-weight: 400;
      }
    `,
  ],
})
export class ReviewItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);

  readonly review = input.required<IepReview>();
  readonly iepId = input.required<string>();
  readonly isLatest = input.required<boolean>();
  /** It is gone, and the focus with it. */
  readonly removed = output<void>();

  private readonly form = viewChild(ReviewForm);
  private readonly file = viewChild(AttachedFile);
  private readonly views = viewChild(ReviewViews);
  /** One that is no longer the latest folds, but not over something that was typed in it. */
  protected readonly isOpen = linkedSignal<boolean, boolean | null>({
    source: this.isLatest,
    computation: (isLatest, before) =>
      isLatest || (!!before?.value && untracked(() => this.hasUnsavedChanges())),
  });

  protected readonly remove = (iep: Iep, id: string) => this.api.removeReview(iep, id);
  protected readonly isThere = (iep: Iep, id: string) =>
    iep.reviews.items.some((r) => r.id === id && r.canChange);
  protected readonly mayStillChange = (iep: Iep) => this.isThere(iep, this.review().id);

  hasUnsavedChanges(): boolean {
    return [this.form(), this.file(), this.views()].some((part) => part?.hasUnsavedChanges());
  }
}

/**
 * The reviews of the IEP, the latest first. They are optional: without one, only who can record one sees the card, and nothing
 * says that one is missing. A re-diagnosis can be started beside them.
 */
@Component({
  selector: 'app-reviews-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, ReviewForm, ReviewItem, SectionTitle],
  template: `
    @let i = iep();
    <section class="card">
      <div class="title">
        <h2
          class="card-title"
          tabindex="-1"
          [id]="titleId"
          [appSectionTitle]="'iep.reviews.title' | transloco"
        >
          {{ 'iep.reviews.title' | transloco }}
        </h2>
        <div class="buttons">
          @if (i.canStartReDiagnosis) {
            <button matButton type="button" (click)="startReDiagnosis()">
              {{ 'iep.ending.reDiagnosis.start' | transloco }}
            </button>
          }
          @if (i.reviews.canRecord && !records()) {
            <button matButton="outlined" type="button" (click)="place.open('record')">
              {{ 'iep.reviews.record' | transloco }}
            </button>
          }
        </div>
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (records()) {
        <div class="form"><app-review-form (closed)="place.close()" /></div>
      }
      @for (r of i.reviews.items; track r.id) {
        <app-review-item
          [review]="r"
          [iepId]="i.id"
          [isLatest]="$first"
          (removed)="leadTo(titleId)"
        />
      } @empty {
        @if (!records()) {
          <p class="muted">{{ 'iep.reviews.optional' | transloco }}</p>
        }
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .form {
        margin-block-end: 12px;
      }
    `,
  ],
})
export class ReviewsCard implements HasUnsavedChanges {
  private readonly openReDiagnosis = reDiagnosisOpener();

  readonly iep = input.required<Iep>();

  private readonly form = viewChild(ReviewForm);
  private readonly items = viewChildren(ReviewItem);
  protected readonly titleId = REVIEWS_TITLE;
  protected readonly leadTo = placeLeader();
  protected readonly place = new FormInPlace<'record'>(() => this.leadTo(REVIEWS_TITLE));
  protected readonly records = computed(
    () => this.iep().reviews.canRecord && !!this.place.opened(),
  );
  /** Why no re-diagnosis started. */
  protected readonly error = signal<string | null>(null);

  hasUnsavedChanges(): boolean {
    return [this.form(), ...this.items()].some((part) => part?.hasUnsavedChanges());
  }

  protected startReDiagnosis(): void {
    this.error.set(null);
    void this.openReDiagnosis(this.iep().student.id, (key) => this.error.set(key));
  }
}
