import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed } from '@shared';
import {
  EMPTY,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  startWith,
  switchMap,
} from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { CANDIDATES_MAX, CareTeamCandidate, CareTeamPage, PersonRef } from '../data-access/models';
import { DxNamePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { SpecializationNames } from './specialization-names';

export interface AddCareTeamMemberData {
  studentId: string;
  /** Anyone of the branch can be added. Otherwise only matching staff are offered. */
  anyone: boolean;
  /** Something is required, so that staff can match it or be outside specialization. */
  hasRequired: boolean;
}

/** Closes with the changed team and who was added, or with the error when the page behind is out of date. */
export type AddCareTeamMemberResult =
  { team: CareTeamPage; added: PersonRef } | { error: ApiError };

/**
 * Adds someone of the student's branch to the care team. Staff who hold a required specialization come first, apart
 * from the others.
 */
@Component({
  selector: 'app-add-care-team-member-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    DxNamePipe,
    FormField,
    LoadFailed,
    SpecializationNames,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.careTeam.add.title' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted intro">{{ 'diagnosis.careTeam.add.intro' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-form-field
        [label]="'diagnosis.careTeam.add.search' | transloco"
        for="care-team-search"
        [control]="search"
      >
        <mat-form-field>
          <input
            matInput
            id="care-team-search"
            type="search"
            dir="auto"
            autocomplete="off"
            [formControl]="search"
          />
        </mat-form-field>
      </app-form-field>
      <div>
        @if (failed()) {
          <app-load-failed class="block" (retry)="again.next()" />
        } @else if (candidates()) {
          @if (!offered().length) {
            <p class="muted" role="status">
              {{ 'diagnosis.careTeam.add.' + (data.anyone ? 'none' : 'noMatching') | transloco }}
            </p>
          } @else {
            @if (data.hasRequired) {
              <section class="matching">
                <h3>{{ 'diagnosis.careTeam.add.matching' | transloco }}</h3>
                @if (matching().length) {
                  <ng-container *ngTemplateOutlet="list; context: { $implicit: matching() }" />
                } @else {
                  <p class="muted">{{ 'diagnosis.careTeam.add.noMatching' | transloco }}</p>
                }
              </section>
            }
            @if (others().length) {
              <section class="others">
                <h3>
                  {{
                    'diagnosis.careTeam.add.' + (data.hasRequired ? 'others' : 'staff') | transloco
                  }}
                </h3>
                @if (data.hasRequired) {
                  <p class="muted">{{ 'diagnosis.careTeam.add.othersHint' | transloco }}</p>
                }
                <ng-container *ngTemplateOutlet="list; context: { $implicit: others() }" />
              </section>
            }
          }
          @if (candidates()!.length >= max) {
            <p class="muted">{{ 'diagnosis.careTeam.add.limit' | transloco: { max } }}</p>
          }
        } @else {
          <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
        }
      </div>
      <ng-template #list let-people>
        <ul>
          @for (c of people; track c.user.id) {
            <li>
              <div class="who">
                <span class="name">{{ c.user | dxName }}</span>
                <app-specialization-names [specializations]="c.specializations" />
              </div>
              <button matButton="outlined" type="button" [disabled]="busy()" (click)="add(c)">
                {{ 'diagnosis.careTeam.add.one' | transloco }}
                <span class="cdk-visually-hidden">{{ c.user | dxName }}</span>
              </button>
            </li>
          }
        </ul>
      </ng-template>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .intro {
      margin-block-start: 0;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .block {
      display: block;
      margin-block-start: 16px;
    }
    section {
      margin-block-start: 16px;
    }
    .others {
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    section p {
      margin: 0;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-block: 8px;
    }
    .who {
      display: grid;
      gap: 4px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    li button {
      flex: none;
    }
  `,
})
export class AddCareTeamMemberDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref =
    inject<MatDialogRef<AddCareTeamMemberDialog, AddCareTeamMemberResult>>(MatDialogRef);
  protected readonly data = inject<AddCareTeamMemberData>(MAT_DIALOG_DATA);

  protected readonly max = CANDIDATES_MAX;
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly again = new Subject<void>();
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** What the API found, null until its first answer. */
  protected readonly candidates = signal<CareTeamCandidate[] | null>(null);
  protected readonly matching = computed(() => (this.candidates() ?? []).filter((c) => c.matches));
  protected readonly others = computed(() =>
    this.data.anyone ? (this.candidates() ?? []).filter((c) => !c.matches) : [],
  );
  protected readonly offered = computed(() => [...this.matching(), ...this.others()]);

  constructor() {
    const typed = this.search.valueChanges.pipe(
      debounceTime(250),
      map((text) => text.trim()),
      startWith(''),
      distinctUntilChanged(),
    );
    merge(typed, this.again.pipe(map(() => this.search.value.trim())))
      .pipe(
        switchMap((search) => {
          this.failed.set(false);
          return this.api.careTeamCandidates(this.data.studentId, search).pipe(
            catchError(() => {
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((found) => this.candidates.set(found));
  }

  protected add({ user }: CareTeamCandidate): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.addToCareTeam(this.data.studentId, user.id).subscribe({
      next: (team) => this.ref.close({ team, added: user }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.')) {
          // On the team already, moved to another branch, no longer matching: what is offered here is out of date.
          this.ref.close({ error: e });
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
