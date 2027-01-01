import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, clearApiErrors, WaitsDirective, TextLangDirective } from '@shared';
import { PROPOSED_DECISIONS, SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { DialogResult, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';
import { EarlierResultText, isMeasuredDifferently } from '../ui/earlier-result';
import { ItemAnswer, ItemTarget } from '../ui/item-answer';
import { ProposalForm, focusFirstInvalid, isAnswered } from '../ui/item-forms';
import { ProposalFields } from '../ui/proposal-fields';
import { CHOICE_STYLES } from '../ui/section-ui';
import {
  ProposalsForm,
  proposalsInput,
  refuseProposals,
  strengthsOf,
  weakPointsOf,
} from './proposals-form';

/** The saved section, and the form of the page with the starting point on it. */
export interface SignSectionData {
  section: SectionDetails;
  proposals: ProposalsForm;
}

/**
 * The review of a saved section before it is signed: how many items have no answer, one proposed decision for each weak
 * point, and the strengths to add to the IEP. Signing ends the editing.
 */
@Component({
  selector: 'app-sign-section-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    EarlierResultText,
    ItemAnswer,
    ItemTarget,
    ProposalFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatCheckbox,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.sign.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (unanswered) {
        <p class="alert alert-warning unanswered" [attr.data-count]="unanswered">
          {{
            'diagnosis.sections.sign.unanswered'
              | transloco: { count: unanswered, total: section.items.length }
          }}
        </p>
      } @else {
        <p>{{ 'diagnosis.sections.sign.allAnswered' | transloco }}</p>
      }
      <p>{{ 'diagnosis.sections.sign.final' | transloco }}</p>

      <h3>{{ 'diagnosis.sections.weakPoints.title' | transloco }}</h3>
      @if (weakPoints.length) {
        <p class="muted">{{ 'diagnosis.sections.sign.weakPointsHint' | transloco }}</p>
      }
      @for (i of weakPoints; track i.id) {
        @let f = proposals.controls.weakPoints.controls[i.id]!;
        @let isMissing = wasTried() && f.controls.decision.invalid;
        <!-- A group each: Angular takes radio buttons with no parent for one question. -->
        <div class="row weak-point" [formGroup]="f">
          <div class="name" [id]="'review-' + i.id">
            <bdi>{{ i | localName }}</bdi>
          </div>
          <p class="muted">
            <bdi>{{ i.skillArea | localName }}</bdi> ·
            <app-item-answer [item]="i" [meanings]="section.ratingMeanings" />
            @if (i.type === 'Quantity') {
              · <app-item-target [item]="i" />
            }
          </p>
          @if (isMeasuredDifferently(i)) {
            <p class="muted earlier">
              <app-earlier-result [item]="i" [meanings]="section.earlierRatingMeanings" />
            </p>
          }
          <div
            class="choices decisions"
            role="radiogroup"
            aria-required="true"
            [attr.aria-labelledby]="'review-' + i.id"
            [attr.aria-describedby]="isMissing ? 'undecided-' + i.id : null"
          >
            @for (d of decisions; track d) {
              <label>
                <input
                  type="radio"
                  formControlName="decision"
                  [value]="d"
                  [attr.name]="'decision-' + i.id"
                />
                <span>{{ 'diagnosis.sections.proposals.decisions.' + d | transloco }}</span>
              </label>
            }
          </div>
          @if (isMissing) {
            <p class="error" [id]="'undecided-' + i.id">
              {{ 'diagnosis.sections.sign.noDecision' | transloco }}
            </p>
          }
          <app-proposal-fields [item]="i" [form]="f" [required]="true" />
        </div>
      } @empty {
        <p class="muted">{{ 'diagnosis.sections.sign.noWeakPoints' | transloco }}</p>
      }

      @if (strengths.length) {
        <h3>{{ 'diagnosis.sections.strengths' | transloco }}</h3>
        <p class="muted">{{ 'diagnosis.sections.sign.strengthsHint' | transloco }}</p>
        @for (i of strengths; track i.id) {
          @let f = proposals.controls.strengths.controls[i.id]!;
          @let isProposed = f.controls.decision.value !== null;
          <div class="row strength">
            <div class="name" [id]="'review-' + i.id">
              <bdi>{{ i | localName }}</bdi>
            </div>
            <p class="muted">
              <bdi>{{ i.skillArea | localName }}</bdi> ·
              <app-item-answer [item]="i" [meanings]="section.ratingMeanings" />
            </p>
            @if (isMeasuredDifferently(i)) {
              <p class="muted earlier">
                <app-earlier-result [item]="i" [meanings]="section.earlierRatingMeanings" />
              </p>
            }
            <mat-checkbox [checked]="isProposed" (change)="propose(f, $event.checked)">
              {{ 'diagnosis.sections.proposals.decisions.AddToIep' | transloco }}
              <span class="cdk-visually-hidden"
                ><bdi>{{ i | localName }}</bdi></span
              >
            </mat-checkbox>
            @if (isProposed) {
              <app-proposal-fields [item]="i" [form]="f" />
            }
          </div>
        }
      }
    </mat-dialog-content>
    <!-- Beside the button: the content is long, and its top is out of sight there. -->
    @for (e of errors(); track e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button matButton="filled" type="button" [appWaits]="busy()" (click)="sign()">
        {{ 'diagnosis.sections.sign.action' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    CHOICE_STYLES,
    `
      p {
        margin: 4px 0;
      }
      h3 {
        margin: 24px 0 4px;
        font-size: 17px;
        font-weight: 700;
        color: var(--color-primary-ink);
      }
      .row {
        padding-block: 16px;
      }
      .row + .row {
        border-block-start: 1px solid var(--color-border);
      }
      .name {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .decisions span {
        padding-inline: 12px;
      }
      .error {
        font-size: 12px;
        font-weight: 500;
        color: var(--color-danger);
      }
      .alert-danger {
        margin: 8px 24px 0;
      }
    `,
  ],
})
export class SignSectionDialog {
  private readonly api = inject(SectionsApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly ref =
    inject<MatDialogRef<SignSectionDialog, DialogResult<SectionDetails>>>(MatDialogRef);
  private readonly data = inject<SignSectionData>(MAT_DIALOG_DATA);

  protected readonly section = this.data.section;
  protected readonly proposals = this.data.proposals;
  protected readonly decisions = PROPOSED_DECISIONS;
  protected readonly isMeasuredDifferently = isMeasuredDifferently;
  protected readonly weakPoints = weakPointsOf(this.section);
  protected readonly strengths = strengthsOf(this.section);
  protected readonly unanswered = this.section.items.filter((i) => !isAnswered(i)).length;
  protected readonly busy = signal(false);
  /** Only then is a missing decision named: a text that comes when the focus moves pushes the next row from the mouse. */
  protected readonly wasTried = signal(false);
  protected readonly errors = signal<string[]>([]);

  /** A strength that is taken back leaves nothing behind: what is out of sight must not stop the signing. */
  protected propose({ controls: c }: ProposalForm, isProposed: boolean): void {
    if (!isProposed) {
      c.priority.reset();
      c.note.reset();
      c.isNoteInternal.reset();
      for (const control of [c.priority, c.note, c.isNoteInternal]) control.markAsDirty();
    }
    c.decision.setValue(isProposed ? 'AddToIep' : null);
    c.decision.markAsDirty();
  }

  protected sign(): void {
    if (this.busy()) return;
    clearApiErrors(this.proposals);
    this.proposals.markAllAsTouched();
    this.wasTried.set(true);
    this.errors.set([]);
    if (this.proposals.invalid) {
      const isUndecided = Object.values(this.proposals.controls.weakPoints.controls).some(
        (f) => f!.controls.decision.invalid,
      );
      this.errors.set([
        isUndecided ? 'diagnosis.errors.sections.weak_points_undecided' : 'validation.failed',
      ]);
      focusFirstInvalid(this.host, this.injector);
      return;
    }
    const sent = proposalsInput(this.proposals, this.section);
    this.busy.set(true);
    this.api.sign(this.section, sent).subscribe({
      next: (done) => this.ref.close({ done }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) {
          this.ref.close({ error: e });
        } else if (e.code === 'validation.failed') {
          this.errors.set([...new Set([e.code, ...refuseProposals(this.proposals, e, sent)])]);
          focusFirstInvalid(this.host, this.injector);
        } else {
          const key = diagnosisErrorKey(e);
          this.errors.set(key ? [key] : []);
        }
      },
    });
  }
}
