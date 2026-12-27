import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, translationChanges } from '@shared';
import { Observable } from 'rxjs';
import { IepGuardianView } from '../data-access/activation-models';
import { GuardianPart, Iep } from '../data-access/models';
import { IepPersonPipe } from '../ui/iep-ui';
import { fieldText } from '../ui/setting-text';
import { fillUntouched } from './controls';
import { EditCard } from './edit-card';
import { GuardianPartsField } from './guardian-parts-field';
import { FormFrame, SectionForm } from './section-form';

/** Changes what the guardian sees of an Active IEP. */
@Component({
  selector: 'app-guardian-view-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, FormFrame, GuardianPartsField],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-guardian-parts-field [control]="form.controls.parts" />
      @if (!view().parts.length) {
        <p class="muted">{{ 'iep.guardianView.willBeTold' | transloco }}</p>
      }
    </app-form-frame>
  `,
  styles: 'p { grid-column: 1 / -1; margin: 0; }',
})
export class GuardianViewForm extends SectionForm {
  readonly view = input.required<IepGuardianView>();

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

  protected send(iep: Iep): Observable<Iep> {
    return this.api.changeGuardianView(iep, this.form.controls.parts.value);
  }
}

/** What the guardian sees of an IEP that was activated, for everyone who reads it. */
@Component({
  selector: 'app-guardian-view-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, EditCard, GuardianViewForm, IepPersonPipe],
  template: `
    @let v = view();
    <app-edit-card #card titleKey="iep.guardianView.title" [canEdit]="v.canChange">
      <ng-template #editor>
        <app-guardian-view-form [view]="v" (closed)="card.close()" />
      </ng-template>
      <p>{{ parts() }}</p>
      <p class="muted">
        {{ 'iep.guardianView.confirmedBy' | transloco }} {{ v.confirmedBy | iepPerson }} ·
        <bdi>{{ v.confirmedAt | appDate: 'datetime' }}</bdi>
      </p>
    </app-edit-card>
  `,
  styles: 'p { margin: 0 0 4px; }',
})
export class GuardianViewCard implements HasUnsavedChanges {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly view = input.required<IepGuardianView>();
  private readonly form = viewChild(GuardianViewForm);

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
}
