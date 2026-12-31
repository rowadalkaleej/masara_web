import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionSummary,
  FormField,
  HasUnsavedChanges,
  ListSelect,
  Loaded,
  LocalNamePipe,
  WaitsDirective,
} from '@shared';
import { merge } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { ALL_ENTRIES } from '../data-access/models';
import { ForPoints } from '../ui/free-points';
import { WordingFields, wordingForm, wordingOf } from './wording-fields';

/** The domain whose goals name a subject. */
const ACADEMIC = 'ACD';

/**
 * Writes an objective in own words: for the points it is opened with, or a goal for a domain. It is a Pending objective until
 * a Supervisor approves it.
 */
@Component({
  selector: 'app-write-objective-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ListSelect,
    LocalNamePipe,
    WordingFields,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (points.length ? 'iep.ownText.title' : 'iep.ownText.domainTitle') | transloco }}
    </h2>
    <form (submit)="$event.preventDefault(); save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p class="muted">{{ 'iep.ownText.pendingHint' | transloco }}</p>
        @if (points.length) {
          <h3>{{ 'iep.objectives.covers' | transloco }}</h3>
          <ul>
            @for (p of points; track p.id) {
              <li>{{ p | localName }}</li>
            }
          </ul>
        } @else {
          <div class="form-grid" [formGroup]="place">
            <app-form-field
              [label]="'iep.ownText.domain' | transloco"
              for="own-domain"
              [required]="true"
              [control]="place.controls.domainId"
            >
              <app-list-select
                inputId="own-domain"
                formControlName="domainId"
                [list]="domains"
                (chosen)="chooseDomain($event)"
              />
            </app-form-field>
            @if (isAcademic()) {
              <app-form-field
                [label]="'iep.ownText.subject' | transloco"
                for="own-subject"
                [required]="true"
                [control]="place.controls.subjectId"
              >
                <app-list-select
                  inputId="own-subject"
                  formControlName="subjectId"
                  [list]="subjects"
                />
              </app-form-field>
            }
          </div>
        }
        <app-wording-fields [form]="wording" idSuffix="new" [showsMissing]="sent()" />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ 'iep.ownText.send' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p,
    ul {
      margin: 0 0 12px;
    }
    ul {
      padding-inline-start: 24px;
      overflow-wrap: anywhere;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    .form-grid {
      margin-block-end: 16px;
    }
  `,
})
export class WriteObjectiveDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly ref = inject<MatDialogRef<WriteObjectiveDialog>>(MatDialogRef);
  protected readonly points = inject<ForPoints>(MAT_DIALOG_DATA).points;
  protected readonly store = inject(IepStore);

  protected readonly wording = wordingForm();
  protected readonly place = new FormGroup({
    domainId: new FormControl<string | null>(null, Validators.required),
    subjectId: new FormControl<string | null>(null, Validators.required),
  });
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isAcademic = signal(false);
  protected readonly domains = Loaded.following<DefinitionSummary[]>(() =>
    this.points.length
      ? null
      : this.definitions.for('catalog.domain').lookup({ limit: ALL_ENTRIES }),
  );
  protected readonly subjects = Loaded.following<DefinitionSummary[]>(() =>
    this.isAcademic()
      ? this.definitions.for('education.subject').lookup({ limit: ALL_ENTRIES })
      : null,
  );
  private readonly mayAdd = computed(() => !!this.store.iep()?.canAddObjective);

  constructor() {
    this.place.controls.subjectId.disable();
    if (this.points.length) this.place.disable();
    merge(this.wording.valueChanges, this.place.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.hold());
    // The page behind says why.
    effect(() => {
      if (!this.mayAdd()) this.ref.close();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.wording.dirty || this.place.dirty;
  }

  protected chooseDomain({ code }: DefinitionSummary): void {
    const isAcademic = code === ACADEMIC;
    this.isAcademic.set(isAcademic);
    const { subjectId } = this.place.controls;
    if (isAcademic) subjectId.enable();
    else subjectId.disable();
  }

  protected save(): void {
    this.sent.set(true);
    this.wording.markAllAsTouched();
    this.place.markAllAsTouched();
    // A disabled form is not valid either.
    if (this.wording.invalid || this.place.invalid) return;
    this.error.set(null);
    const { domainId, subjectId } = this.place.getRawValue();
    const written = {
      wording: wordingOf(this.wording),
      pointIds: this.points.map((p) => p.id),
      domainId,
      subjectId: this.isAcademic() ? subjectId : null,
    };
    this.store.save((iep) => this.api.writeObjective(iep, written), {
      done: () => this.ref.close(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.canAddObjective,
    });
  }

  /** Once something was typed, only Cancel closes it: a click beside it or the Escape key would lose it. */
  private hold(): void {
    this.ref.disableClose = this.hasUnsavedChanges();
  }
}
