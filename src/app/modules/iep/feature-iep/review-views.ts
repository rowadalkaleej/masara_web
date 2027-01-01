import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, TextLangDirective } from '@shared';
import { Observable } from 'rxjs';
import { Iep, NOTE_MAX } from '../data-access/models';
import { IepReview } from '../data-access/review-models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { fillUntouched } from './controls';
import { FormInPlace } from './form-in-place';
import { FormFrame, SectionForm, WrittenField } from './section-form';

const canWrite = (review: IepReview | undefined): boolean =>
  !!review && (review.canAddView || review.views.some((v) => v.canEdit));

/** The caller's own view of a review: a first one, or a change of it. */
@Component({
  selector: 'app-review-view-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, FormFrame, WrittenField],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-written-field
        [label]="'iep.reviews.view.mine' | transloco"
        [inputId]="'my-view-' + review().id"
        [control]="form.controls.text"
        [max]="max"
        [rows]="3"
      />
    </app-form-frame>
  `,
})
export class ReviewViewForm extends SectionForm {
  readonly review = input.required<IepReview>();

  protected readonly max = NOTE_MAX;
  protected readonly form = new FormGroup({
    text: new FormControl('', {
      nonNullable: true,
      validators: [
        // Nobody has to write one, so the message names the way out too.
        ({ value }) => (value.trim() ? null : { api: { code: 'iep.reviews.view.empty' } }),
        Validators.maxLength(NOTE_MAX),
      ],
    }),
  });

  constructor() {
    super();
    effect(() => {
      const text = this.review().views.find((v) => v.canEdit)?.text ?? '';
      untracked(() => fillUntouched(this.form, { text }, [['text']]));
    });
  }

  protected isNew(): boolean {
    return this.review().canAddView;
  }

  protected override mayStill(iep: Iep): boolean {
    return canWrite(iep.reviews.items.find((r) => r.id === this.review().id));
  }

  protected isThere(): boolean {
    return true;
  }

  protected send(iep: Iep): Observable<Iep> {
    return this.api.writeReviewView(iep, this.review().id, this.form.getRawValue().text.trim());
  }
}

/** What the care team thinks of a review. Each member writes one view, and changes it where it stands. */
@Component({
  selector: 'app-review-views',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    IepPersonPipe,
    MatButton,
    ReviewViewForm,
    TextLangDirective,
  ],
  template: `
    @let r = review();
    @if (r.views.length || r.canAddView) {
      <h3 #heading tabindex="-1">{{ 'iep.reviews.view.title' | transloco }}</h3>
      @for (v of r.views; track v.author.id) {
        @if (!(v.canEdit && writes())) {
          <div class="view">
            <p class="muted">
              <bdi>{{ v.author | iepPerson }}</bdi> · <bdi>{{ v.writtenAt | appDate }}</bdi>
              @if (v.changedAt) {
                · {{ 'iep.reviews.view.changedAt' | transloco }}
                <bdi>{{ v.changedAt | appDate }}</bdi>
              }
            </p>
            <p class="text">
              <bdi>{{ v.text }}</bdi>
            </p>
          </div>
        }
      }
      @if (writes()) {
        <div class="form"><app-review-view-form [review]="r" (closed)="place.close()" /></div>
      } @else if (mayWrite()) {
        <button matButton="outlined" type="button" (click)="place.open('view')">
          {{ 'iep.reviews.view.' + (r.canAddView ? 'add' : 'change') | transloco }}
        </button>
      }
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      p {
        margin: 0;
      }
      .view {
        margin-block-end: 12px;
      }
    `,
  ],
})
export class ReviewViews implements HasUnsavedChanges {
  readonly review = input.required<IepReview>();

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly form = viewChild(ReviewViewForm);
  protected readonly place = new FormInPlace<'view'>(() => this.heading()?.nativeElement.focus());
  protected readonly mayWrite = computed(() => canWrite(this.review()));
  protected readonly writes = computed(() => this.mayWrite() && !!this.place.opened());

  hasUnsavedChanges(): boolean {
    return !!this.form()?.hasUnsavedChanges();
  }
}
