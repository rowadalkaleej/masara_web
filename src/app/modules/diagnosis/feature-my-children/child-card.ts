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
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { provideTranslocoScope, TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag } from '@shared';
import { forkJoin, of, catchError } from 'rxjs';
import { Answer, ChildDiagnosis, Questionnaire, SharedEvaluation } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DxPairPipe, DxTextPipe, RatingPicker, diagnosisErrorKey } from '../ui/diagnosis-ui';

/**
 * The parent's view of a child's diagnosis and evaluations (W7, E1, E6): the confirmed diagnoses' names, the open
 * questionnaire the parent answers, and each approved evaluation as far as the supervisor shared it.
 */
@Component({
  selector: 'app-dx-child-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideTranslocoScope('diagnosis')],
  imports: [
    FormsModule,
    TranslocoPipe,
    AppDatePipe,
    Tag,
    DxPairPipe,
    DxTextPipe,
    RatingPicker,
    MatButton,
    MatFormField,
    MatInput,
  ],
  template: `
    @if (diagnoses().length || questionnaires().length || evaluations().length) {
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.parent.title' | transloco }}</h2>
        @if (diagnoses().length) {
          <div class="row">
            <span class="filter-label">{{ 'diagnosis.parent.diagnoses' | transloco }}:</span>
            @for (d of diagnoses(); track d.diagnosisId) {
              <app-tag [tone]="d.isPrimary ? 'primary' : 'neutral'">{{ d | dxPair }}</app-tag>
            }
          </div>
        }

        @for (q of questionnaires(); track q.evaluationId) {
          <section class="block">
            <h3>
              {{ 'diagnosis.parent.questionnaire' | transloco }} — {{ q | dxPair: 'type' }} ({{
                q.startedAt | appDate
              }})
            </h3>
            @if (q.open) {
              <p class="muted">{{ 'diagnosis.parent.questionnaireHint' | transloco }}</p>
            } @else {
              <p class="muted">{{ 'diagnosis.parent.questionnaireClosed' | transloco }}</p>
            }
            @for (item of q.items; track item.itemId) {
              @let a = answer(item.itemId, item.answer);
              <div class="item">
                <div>
                  <strong>{{ item | dxPair }}</strong>
                  <div class="muted">{{ item | dxPair: 'heading' }}</div>
                  @if (item | dxText: 'observableBehavior'; as ob) {
                    <div class="muted">{{ ob }}</div>
                  }
                </div>
                <div>
                  @if (item.unit) {
                    <mat-form-field>
                      <input
                        matInput
                        type="number"
                        dir="ltr"
                        [disabled]="!q.open"
                        [(ngModel)]="a.number"
                        [attr.aria-label]="(item | dxPair) + ' (' + item.unit + ')'"
                      />
                    </mat-form-field>
                    <span class="muted">{{ item.unit }}</span>
                  } @else {
                    <app-rating-picker
                      [name]="'q-' + item.itemId"
                      [rating]="q.rating"
                      [label]="item | dxPair"
                      [disabled]="!q.open"
                      [(value)]="a.score"
                    />
                  }
                  <mat-form-field class="note">
                    <input
                      matInput
                      maxlength="1000"
                      [disabled]="!q.open"
                      [(ngModel)]="a.note"
                      [attr.aria-label]="'diagnosis.evaluations.note' | transloco"
                      [placeholder]="'diagnosis.evaluations.note' | transloco"
                    />
                  </mat-form-field>
                </div>
              </div>
            }
            @if (q.open) {
              <div class="form-actions">
                <button matButton="filled" type="button" [disabled]="busy()" (click)="save(q)">
                  {{ 'diagnosis.parent.send' | transloco }}
                </button>
              </div>
            }
          </section>
        }

        @for (e of evaluations(); track e.evaluationId) {
          <section class="block">
            <h3>
              {{ e | dxPair: 'type' }} —
              {{ 'diagnosis.parent.approvedOn' | transloco: { date: (e.approvedAt | appDate) } }}
            </h3>
            @if (e.summary) {
              <p>{{ e.summary }}</p>
            }
            @if (e.points.length) {
              <ul class="points">
                @for (p of e.points; track $index) {
                  <li>
                    <strong>{{ p | dxPair }}</strong>
                    <span class="muted">— {{ p | dxPair: 'heading' }}</span>
                    @if (p.unit && p.number !== null) {
                      <app-tag tone="neutral">{{ p.number }} {{ p.unit }}</app-tag>
                    } @else if (p.score !== null) {
                      <app-tag tone="neutral">{{ p.score }} / 10</app-tag>
                    }
                    <app-tag [tone]="p.decision === 'AddToIep' ? 'primary' : 'neutral'">
                      {{ 'diagnosis.decisionValues.' + p.decision | transloco }}
                    </app-tag>
                  </li>
                }
              </ul>
            }
          </section>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 16px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .block {
      margin-block-start: 16px;
      padding-block-start: 12px;
      border-block-start: 1px solid var(--color-border);
    }
    .block h3 {
      margin: 0 0 8px;
      font-size: 15px;
    }
    .item {
      display: grid;
      grid-template-columns: minmax(12rem, 1fr) 2fr;
      gap: 8px 16px;
      padding-block: 8px;
      border-block-end: 1px solid var(--color-border);
    }
    @media (max-width: 720px) {
      .item {
        grid-template-columns: 1fr;
      }
    }
    .note {
      inline-size: 100%;
      margin-block-start: 6px;
    }
    .points {
      margin: 0;
      padding-inline-start: 20px;
    }
    .points li {
      margin-block: 4px;
    }
  `,
})
export class ChildDiagnosisCard {
  private readonly api = inject(DiagnosisApi);
  private readonly notifications = inject(NotificationService);
  readonly studentId = input.required<string>();
  protected readonly diagnoses = signal<ChildDiagnosis[]>([]);
  protected readonly questionnaires = signal<Questionnaire[]>([]);
  protected readonly evaluations = signal<SharedEvaluation[]>([]);
  protected readonly busy = signal(false);
  protected readonly hasAny = computed(
    () => !!(this.diagnoses().length || this.questionnaires().length || this.evaluations().length),
  );
  private answers = new Map<string, Answer>();

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() => this.load(id));
    });
  }

  private load(id: string): void {
    forkJoin({
      diagnoses: this.api.childDiagnoses(id).pipe(catchError(() => of([] as ChildDiagnosis[]))),
      questionnaires: this.api.questionnaires(id).pipe(catchError(() => of([] as Questionnaire[]))),
      evaluations: this.api
        .childEvaluations(id)
        .pipe(catchError(() => of([] as SharedEvaluation[]))),
    }).subscribe((r) => {
      this.answers = new Map();
      this.diagnoses.set(r.diagnoses);
      this.questionnaires.set(r.questionnaires);
      this.evaluations.set(r.evaluations);
    });
  }

  protected answer(itemId: string, saved: Answer | null): Answer {
    let a = this.answers.get(itemId);
    if (!a) {
      a = { resultState: null, score: null, number: null, note: null, ...(saved ?? {}) };
      this.answers.set(itemId, a);
    }
    return a;
  }

  protected save(q: Questionnaire): void {
    const answers = q.items
      .map((i) => ({ itemId: i.itemId, ...this.answer(i.itemId, i.answer) }))
      .filter((a) => a.score !== null || a.number !== null || !!a.note?.trim())
      .map((a) => ({
        ...a,
        resultState: a.score !== null || a.number !== null ? ('Scored' as const) : a.resultState,
      }));
    this.busy.set(true);
    this.api.saveQuestionnaire(this.studentId(), q.evaluationId, answers).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('diagnosis.parent.sent');
        this.load(this.studentId());
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        const key = diagnosisErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
