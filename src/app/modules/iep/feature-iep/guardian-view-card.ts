import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, HasUnsavedChanges, translationChanges } from '@shared';
import { Observable } from 'rxjs';
import { IepGuardianView } from '../data-access/activation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { GuardianPart, Iep } from '../data-access/models';
import { IepPersonPipe } from '../ui/iep-ui';
import { fieldText } from '../ui/setting-text';
import { fillUntouched } from './controls';
import { EditCard } from './edit-card';
import { GuardianPartsField } from './guardian-parts-field';
import { FormFrame, SectionForm } from './section-form';

/** Changes what the guardian sees of an IEP that was activated, also after it ended. */
@Component({
  selector: 'app-guardian-view-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, FormFrame, GuardianPartsField],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-guardian-parts-field [control]="form.controls.parts" [hasEnded]="hasEnded()" />
      @if (view().isCancelledShown === false) {
        <p class="muted">{{ 'iep.guardianView.cancelled.partsLater' | transloco }}</p>
      } @else if (!view().parts.length) {
        <p class="muted">{{ 'iep.guardianView.willBeTold' | transloco }}</p>
      }
    </app-form-frame>
  `,
  styles: 'p { grid-column: 1 / -1; margin: 0; }',
})
export class GuardianViewForm extends SectionForm {
  private readonly confirm = inject(ConfirmService);

  readonly view = input.required<IepGuardianView>();
  readonly hasEnded = input.required<boolean>();

  protected readonly form = new FormGroup({
    parts: new FormControl<GuardianPart[]>([], { nonNullable: true }),
  });

  constructor() {
    super();
    effect(() => {
      const { parts } = this.view();
      untracked(() => fillUntouched(this.form, { parts }, [['parts']]));
    });
  }

  protected isNew(): boolean {
    return false;
  }

  protected override mayStill(iep: Iep): boolean {
    return !!iep.guardianView?.canChange;
  }

  protected isThere(): boolean {
    return true;
  }

  /** Medical information is shown only after a question. While the whole IEP is hidden, nothing is shown yet. */
  protected override async save(): Promise<void> {
    const { parts, isCancelledShown } = this.view();
    const showsMedical =
      isCancelledShown !== false &&
      !parts.includes('MedicalInformation') &&
      this.form.controls.parts.value.includes('MedicalInformation');
    if (
      showsMedical &&
      !(await this.confirm.ask({
        titleKey: 'iep.guardianView.medical.title',
        messageKey: 'iep.guardianView.medical.message',
        acceptKey: 'iep.guardianView.medical.show',
      }))
    ) {
      return;
    }
    super.save();
  }

  protected send(iep: Iep): Observable<Iep> {
    return this.api.changeGuardianView(iep, this.form.controls.parts.value);
  }
}

/**
 * What the guardian sees of an IEP that was activated, for everyone who reads it. Of a Cancelled one it says first whether they
 * see it at all, which whoever may change the parts decides here too.
 */
@Component({
  selector: 'app-guardian-view-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, EditCard, GuardianViewForm, IepPersonPipe, MatButton],
  template: `
    @let v = view();
    <app-edit-card #card titleKey="iep.guardianView.title" [canEdit]="v.canChange">
      <ng-template #editor>
        <app-guardian-view-form
          [view]="v"
          [hasEnded]="status() !== 'Active'"
          (closed)="card.close()"
        />
      </ng-template>
      @if (status() === 'Cancelled') {
        <p class="whole">
          <strong>{{
            'iep.guardianView.cancelled.' + (v.isCancelledShown ? 'shown' : 'hidden') | transloco
          }}</strong>
        </p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (v.canChange) {
          @if (v.isCancelledShown || v.parts.length) {
            <p>
              {{
                'iep.guardianView.cancelled.' + (v.isCancelledShown ? 'hideHint' : 'showHint')
                  | transloco
              }}
            </p>
            <!-- One button, so that the focus stays on it. -->
            <button
              matButton="outlined"
              type="button"
              [disabled]="store.busy()"
              (click)="toggle(!v.isCancelledShown)"
            >
              {{
                'iep.guardianView.cancelled.' + (v.isCancelledShown ? 'hide' : 'show') | transloco
              }}
            </button>
          } @else {
            <p>{{ 'iep.guardianView.cancelled.nothingToShow' | transloco }}</p>
          }
        }
      }
      @if (status() !== 'Active') {
        <p class="about">
          {{
            'iep.guardianView.about.' +
              (v.isCancelledShown === false ? 'CancelledHidden' : status()) | transloco
          }}
        </p>
      }
      <p class="parts">{{ parts() }}</p>
      <p class="muted">
        {{ 'iep.guardianView.confirmedBy' | transloco }} {{ v.confirmedBy | iepPerson }} ·
        <bdi>{{ v.confirmedAt | appDate: 'datetime' }}</bdi>
      </p>
    </app-edit-card>
  `,
  styles: `
    p {
      margin: 0 0 4px;
    }
    .about {
      margin-block-start: 12px;
    }
  `,
})
export class GuardianViewCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(IepStore);

  readonly view = input.required<IepGuardianView>();
  /** Of the IEP. */
  readonly status = input.required<Iep['status']>();
  private readonly form = viewChild(GuardianViewForm);
  protected readonly error = signal<string | null>(null);

  /** "Services, Progress, and Placement", or that they see nothing. */
  protected readonly parts = computed(() => {
    this.translations();
    return fieldText(
      'guardianView',
      this.view().parts.join(','),
      this.language.code(),
      (key, params) => this.transloco.translate(key, params),
    );
  });

  hasUnsavedChanges(): boolean {
    return !!this.form()?.hasUnsavedChanges();
  }

  /** Hides the whole Cancelled IEP at once, or shows it after a question that names what the guardian then sees. */
  protected async toggle(isShown: boolean): Promise<void> {
    if (isShown && !(await this.asksToShow())) return;
    this.error.set(null);
    this.store.save((iep) => this.api.showCancelled(iep, isShown), {
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.status === 'Cancelled' && !!iep.guardianView?.canChange,
    });
  }

  private asksToShow(): Promise<boolean> {
    const hasMedical = this.view().parts.includes('MedicalInformation');
    return this.confirm.ask({
      titleKey: 'iep.guardianView.cancelled.confirm.title',
      messageKey: `iep.guardianView.cancelled.confirm.${hasMedical ? 'withMedical' : 'message'}`,
      params: { parts: this.parts() },
      acceptKey: 'iep.guardianView.cancelled.show',
    });
  }
}
