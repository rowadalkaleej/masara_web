import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe } from '@shared';
import { catchError, of } from 'rxjs';
import {
  DisabilityProfile,
  DisabilityProfileInput,
  NamedItem,
  StudentRights,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DX_STYLES, diagnosisErrorKey } from '../ui/diagnosis-ui';

const EMPTY: DisabilityProfileInput = {
  noorCategoryId: null,
  disabilityCardNumber: null,
  disabilityCardExpiry: null,
  familyHistory: null,
  familyHistoryRelation: null,
  chronicConditions: null,
};

/** The student's disability profile (DX11): Noor category, disability card, family history, chronic conditions. */
@Component({
  selector: 'app-dx-profile-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    AppDatePipe,
    MatButton,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">{{ 'diagnosis.profile.title' | transloco }}</h3>
        <span class="spacer"></span>
        @if (rights().canManage && !editing()) {
          <button matButton="outlined" type="button" (click)="editing.set(true)">
            {{ 'diagnosis.common.edit' | transloco }}
          </button>
        }
      </div>
      @if (editing()) {
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <div class="stack">
            <span class="filter-label" id="pr-noor">{{
              'diagnosis.profile.noor' | transloco
            }}</span>
            <mat-form-field>
              <mat-select aria-labelledby="pr-noor" [(ngModel)]="model.noorCategoryId">
                <mat-option [value]="null">—</mat-option>
                @for (n of noor(); track n.id) {
                  <mat-option [value]="n.id">{{ n | localName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
          <div class="stack">
            <label class="filter-label" for="pr-card">{{
              'diagnosis.profile.card' | transloco
            }}</label>
            <mat-form-field
              ><input
                matInput
                id="pr-card"
                dir="ltr"
                maxlength="50"
                [(ngModel)]="model.disabilityCardNumber"
            /></mat-form-field>
          </div>
          <div class="stack">
            <label class="filter-label" for="pr-exp">{{
              'diagnosis.profile.cardExpiry' | transloco
            }}</label>
            <mat-form-field
              ><input matInput type="date" id="pr-exp" [(ngModel)]="model.disabilityCardExpiry"
            /></mat-form-field>
          </div>
          <div class="stack">
            <span class="filter-label" id="pr-fam">{{
              'diagnosis.profile.familyHistory' | transloco
            }}</span>
            <mat-form-field>
              <mat-select aria-labelledby="pr-fam" [(ngModel)]="model.familyHistory">
                <mat-option [value]="null">—</mat-option>
                <mat-option [value]="true">{{ 'diagnosis.common.yes' | transloco }}</mat-option>
                <mat-option [value]="false">{{ 'diagnosis.common.no' | transloco }}</mat-option>
              </mat-select>
            </mat-form-field>
          </div>
          @if (model.familyHistory) {
            <div class="stack">
              <label class="filter-label" for="pr-rel">{{
                'diagnosis.profile.relation' | transloco
              }}</label>
              <mat-form-field
                ><input
                  matInput
                  id="pr-rel"
                  maxlength="200"
                  [(ngModel)]="model.familyHistoryRelation"
              /></mat-form-field>
            </div>
          }
          <div class="stack">
            <label class="filter-label" for="pr-chronic">{{
              'diagnosis.profile.chronic' | transloco
            }}</label>
            <mat-form-field>
              <textarea
                matInput
                id="pr-chronic"
                rows="2"
                maxlength="2000"
                [(ngModel)]="model.chronicConditions"
              ></textarea>
            </mat-form-field>
          </div>
        </div>
        <div class="form-actions">
          <button matButton type="button" (click)="cancel()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="button" [disabled]="busy()" (click)="save()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      } @else {
        <dl class="facts">
          <div>
            <dt>{{ 'diagnosis.profile.noor' | transloco }}</dt>
            <dd>{{ noorItem() ? (noorItem() | localName) : '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'diagnosis.profile.card' | transloco }}</dt>
            <dd dir="ltr">{{ profile()?.disabilityCardNumber || '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'diagnosis.profile.cardExpiry' | transloco }}</dt>
            <dd>
              {{
                profile()?.disabilityCardExpiry ? (profile()!.disabilityCardExpiry | appDate) : '—'
              }}
            </dd>
          </div>
          <div>
            <dt>{{ 'diagnosis.profile.familyHistory' | transloco }}</dt>
            <dd>
              @switch (profile()?.familyHistory) {
                @case (true) {
                  {{ 'diagnosis.common.yes' | transloco }}
                  {{
                    profile()?.familyHistoryRelation ? '· ' + profile()!.familyHistoryRelation : ''
                  }}
                }
                @case (false) {
                  {{ 'diagnosis.common.no' | transloco }}
                }
                @default {
                  —
                }
              }
            </dd>
          </div>
          <div>
            <dt>{{ 'diagnosis.profile.chronic' | transloco }}</dt>
            <dd>{{ profile()?.chronicConditions || '—' }}</dd>
          </div>
        </dl>
      }
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      dl.facts {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
        gap: 8px 24px;
        margin: 0;
      }
      dl.facts div {
        display: flex;
        flex-direction: column;
      }
      dl.facts dt {
        font-size: 13px;
        color: var(--color-text-secondary);
      }
      dl.facts dd {
        margin: 0;
      }
    `,
  ],
})
export class ProfileCard {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  readonly studentId = input.required<string>();
  readonly rights = input.required<StudentRights>();
  protected readonly profile = signal<DisabilityProfile | null>(null);
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected model: DisabilityProfileInput = { ...EMPTY };
  protected readonly noor = toSignal(
    this.api.noorCategories().pipe(catchError(() => of([] as NamedItem[]))),
    { initialValue: [] as NamedItem[] },
  );
  protected readonly noorItem = computed(() =>
    this.noor().find((n) => n.id === this.profile()?.noorCategoryId),
  );

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() =>
        this.api.profile(id).subscribe({
          next: (p) => this.set(p),
          error: () => this.profile.set(null),
        }),
      );
    });
  }

  private set(p: DisabilityProfile): void {
    this.profile.set(p);
    this.model = {
      noorCategoryId: p.noorCategoryId,
      disabilityCardNumber: p.disabilityCardNumber,
      disabilityCardExpiry: p.disabilityCardExpiry,
      familyHistory: p.familyHistory,
      familyHistoryRelation: p.familyHistoryRelation,
      chronicConditions: p.chronicConditions,
    };
  }

  protected cancel(): void {
    const p = this.profile();
    if (p) this.set(p);
    this.editing.set(false);
  }

  protected save(): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.setProfile(this.studentId(), this.model).subscribe({
      next: (p) => {
        this.busy.set(false);
        this.set(p);
        this.editing.set(false);
        this.notifications.success('diagnosis.saved');
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
