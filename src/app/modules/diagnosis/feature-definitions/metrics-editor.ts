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
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, Tag } from '@shared';
import { catchError, combineLatest, debounceTime, of, switchMap } from 'rxjs';
import {
  BankItem,
  DISCIPLINES,
  Discipline,
  MetricInput,
  MetricItem,
  MetricOptions,
  NewMetricInput,
  RESPONDENTS,
  Respondent,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import {
  DX_STYLES,
  DxPairPipe,
  ScaleChips,
  WIDE_DIALOG,
  diagnosisErrorKey,
} from '../ui/diagnosis-ui';

/** A row of the editor: what is sent back (`MetricInput`) plus what is shown. */
export interface MetricRow extends MetricInput {
  nameAr: string;
  nameEn: string;
  headingKey: string;
  headingNameAr: string;
  headingNameEn: string;
  skillActive: boolean;
}

export function rowOf(m: MetricItem): MetricRow {
  return {
    skillId: m.skillId,
    newMetric: null,
    scaleId: m.scaleId,
    discipline: m.discipline,
    subjectId: m.subjectId,
    respondent: m.respondent,
    required: m.required,
    threshold: m.threshold,
    higherIsBetter: m.higherIsBetter,
    nameAr: m.nameAr,
    nameEn: m.nameEn,
    headingKey: m.headingId,
    headingNameAr: m.headingNameAr,
    headingNameEn: m.headingNameEn,
    skillActive: m.skillActive,
  };
}

/** The rows to send: only the wire fields. */
export function metricInputs(rows: readonly MetricRow[]): MetricInput[] {
  return rows.map((r) => ({
    skillId: r.skillId ?? null,
    newMetric: r.newMetric ?? null,
    scaleId: r.scaleId,
    discipline: r.discipline,
    subjectId: r.subjectId ?? null,
    respondent: r.respondent,
    required: r.required,
    threshold: r.threshold ?? null,
    higherIsBetter: r.higherIsBetter,
  }));
}

/** Groups rows by heading, keeping the first appearance order of headings. */
export function groupByHeading<T extends { headingKey: string }>(rows: readonly T[]) {
  const groups: { key: string; first: T; rows: { row: T; index: number }[] }[] = [];
  rows.forEach((row, index) => {
    let g = groups.find((x) => x.key === row.headingKey);
    if (!g) {
      g = { key: row.headingKey, first: row, rows: [] };
      groups.push(g);
    }
    g.rows.push({ row, index });
  });
  return groups;
}

/**
 * The evaluation metrics of a diagnosis, or the shared core when `diagnosisId` is null (R3, R4, R11, E7): grouped by
 * heading; scale, discipline, who answers and required per metric; add from the bank or add a new metric (a new
 * Catalog skill); reorder; preview of the evaluation form. Saved as one full list.
 */
@Component({
  selector: 'app-dx-metrics-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    DxPairPipe,
    ScaleChips,
    Tag,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatFormField,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <div class="card-head">
      <p class="muted">
        {{ (diagnosisId() ? 'diagnosis.metrics.hint' : 'diagnosis.metrics.coreHint') | transloco }}
      </p>
      <span class="spacer"></span>
      @if (canManage()) {
        <button matButton="outlined" type="button" (click)="addFromBank()">
          <mat-icon svgIcon="library_add" /> {{ 'diagnosis.metrics.addFromBank' | transloco }}
        </button>
        @if (canCreateSkill()) {
          <button matButton="outlined" type="button" (click)="addNew()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.metrics.addNew' | transloco }}
          </button>
        }
        <button matButton="filled" type="button" (click)="save()" [disabled]="busy() || !dirty()">
          <mat-icon svgIcon="save" /> {{ 'diagnosis.metrics.save' | transloco }}
        </button>
      }
    </div>
    @if (rows().length) {
      <div class="dx-wrap">
        <table class="dx">
          <thead>
            <tr>
              <th scope="col">{{ 'diagnosis.metrics.metric' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.metrics.scale' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.metrics.discipline' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.metrics.respondent' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.editor.required' | transloco }}</th>
              <th scope="col" class="actions">
                <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          @for (g of groups(); track g.key) {
            <tbody>
              <tr class="heading">
                <th scope="colgroup" colspan="6">{{ g.first | dxPair: 'heading' }}</th>
              </tr>
              @for (x of g.rows; track x.index) {
                @let r = x.row;
                <tr>
                  <td>
                    {{ r | localName }}
                    @if (r.newMetric) {
                      <app-tag tone="primary">{{ 'diagnosis.metrics.new' | transloco }}</app-tag>
                    }
                    @if (!r.skillActive) {
                      <app-tag tone="neutral">{{
                        'diagnosis.statuses.Inactive' | transloco
                      }}</app-tag>
                    }
                  </td>
                  <td>
                    <mat-form-field>
                      <mat-select
                        [(ngModel)]="r.scaleId"
                        (ngModelChange)="touch()"
                        [disabled]="!canManage()"
                        [aria-label]="'diagnosis.metrics.scale' | transloco"
                      >
                        <mat-option [value]="null">{{
                          'diagnosis.metrics.numberOnly' | transloco
                        }}</mat-option>
                        @for (s of options()?.scales ?? []; track s.id) {
                          <mat-option [value]="s.id">{{ s | localName }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-form-field>
                      <mat-select
                        [(ngModel)]="r.discipline"
                        (ngModelChange)="touch()"
                        [disabled]="!canManage()"
                        [aria-label]="'diagnosis.metrics.discipline' | transloco"
                      >
                        @for (d of disciplines; track d) {
                          <mat-option [value]="d">{{
                            'diagnosis.disciplines.' + d | transloco
                          }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-form-field>
                      <mat-select
                        [(ngModel)]="r.respondent"
                        (ngModelChange)="touch()"
                        [disabled]="!canManage()"
                        [aria-label]="'diagnosis.metrics.respondent' | transloco"
                      >
                        @for (d of respondents; track d) {
                          <mat-option [value]="d">{{
                            'diagnosis.respondents.' + d | transloco
                          }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  </td>
                  <td>
                    <mat-checkbox
                      [(ngModel)]="r.required"
                      (ngModelChange)="touch()"
                      [disabled]="!canManage()"
                      [aria-label]="'diagnosis.editor.required' | transloco"
                    />
                  </td>
                  <td class="actions">
                    @if (canManage()) {
                      <button
                        matIconButton
                        type="button"
                        (click)="move(x.index, -1)"
                        [disabled]="x.index === 0"
                        [attr.aria-label]="'diagnosis.common.moveUp' | transloco"
                        [matTooltip]="'diagnosis.common.moveUp' | transloco"
                      >
                        <mat-icon svgIcon="arrow_upward" />
                      </button>
                      <button
                        matIconButton
                        type="button"
                        (click)="move(x.index, 1)"
                        [disabled]="x.index === rows().length - 1"
                        [attr.aria-label]="'diagnosis.common.moveDown' | transloco"
                        [matTooltip]="'diagnosis.common.moveDown' | transloco"
                      >
                        <mat-icon svgIcon="arrow_downward" />
                      </button>
                      <button
                        matIconButton
                        type="button"
                        (click)="remove(x.index)"
                        [attr.aria-label]="'common.remove' | transloco"
                        [matTooltip]="'common.remove' | transloco"
                      >
                        <mat-icon svgIcon="delete" />
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          }
        </table>
      </div>
      <section class="preview">
        <h3 class="card-title">{{ 'diagnosis.metrics.preview' | transloco }}</h3>
        @for (g of groups(); track g.key) {
          <h4>{{ g.first | dxPair: 'heading' }}</h4>
          @for (x of g.rows; track x.index) {
            <div class="preview-item">
              <span>{{ x.row | localName }}</span>
              @if (scale(x.row.scaleId); as s) {
                <app-scale-chips
                  [name]="'pv-' + x.index"
                  [levels]="s.levels"
                  [label]="x.row | localName"
                  [disabled]="true"
                />
              } @else {
                <span class="muted">{{ 'diagnosis.metrics.numberOnly' | transloco }}</span>
              }
            </div>
          }
        }
      </section>
    } @else if (loaded()) {
      <p class="muted">{{ 'diagnosis.metrics.empty' | transloco }}</p>
    }
  `,
  styles: [
    DX_STYLES,
    `
      tr.heading th {
        background: var(--color-surface-muted);
        color: var(--color-primary-ink);
        font-weight: 700;
      }
      table.dx td mat-form-field {
        inline-size: 100%;
        min-inline-size: 9rem;
      }
      .preview {
        margin-block-start: 24px;
      }
      .preview-item {
        display: grid;
        grid-template-columns: minmax(12rem, 1fr) 2fr;
        gap: 12px;
        align-items: center;
        padding-block: 6px;
        border-block-end: 1px solid var(--color-border);
      }
    `,
  ],
})
export class MetricsEditor {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  /** The diagnosis, or null for the shared core. */
  readonly diagnosisId = input<string | null>(null);

  protected readonly disciplines = DISCIPLINES;
  protected readonly respondents = RESPONDENTS;
  protected readonly rows = signal<MetricRow[]>([]);
  protected readonly loaded = signal(false);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly groups = computed(() => groupByHeading(this.rows()));
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));
  protected readonly canCreateSkill = computed(() =>
    this.auth.hasPermission(DP.catalogDevelopmentManage),
  );
  protected readonly options = toSignal(
    this.api.metricOptions().pipe(catchError(() => of(null as MetricOptions | null))),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const id = this.diagnosisId();
      untracked(() => this.load(id));
    });
  }

  private load(id: string | null): void {
    this.api.metrics(id).subscribe({
      next: (items) => {
        this.rows.set(items.map(rowOf));
        this.loaded.set(true);
        this.dirty.set(false);
      },
      error: (e: ApiError) => {
        this.loaded.set(true);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }

  protected scale(id: string | null) {
    return id ? this.options()?.scales.find((s) => s.id === id) : undefined;
  }

  protected touch(): void {
    this.dirty.set(true);
  }

  protected move(i: number, delta: number): void {
    const list = [...this.rows()];
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.rows.set(list);
    this.touch();
  }

  protected remove(i: number): void {
    this.rows.update((list) => list.filter((_, k) => k !== i));
    this.touch();
  }

  private defaultScaleId(): string | null {
    const scales = this.options()?.scales ?? [];
    return (scales.find((s) => s.code === 'WMG-3') ?? scales[0])?.id ?? null;
  }

  protected addFromBank(): void {
    this.dialog
      .open(MetricBankDialog, {
        ...WIDE_DIALOG,
        data: {
          domains: this.options()?.domains ?? [],
          taken: this.rows()
            .map((r) => r.skillId)
            .filter((x): x is string => !!x),
        },
      })
      .afterClosed()
      .subscribe((picked: BankItem[] | undefined) => {
        if (!picked?.length) return;
        const scaleId = this.defaultScaleId();
        this.rows.update((list) => [
          ...list,
          ...picked.map((b) => ({
            skillId: b.skillId,
            newMetric: null,
            scaleId,
            discipline: 'SpecialEducation' as Discipline,
            subjectId: null,
            respondent: 'Staff' as Respondent,
            required: true,
            threshold: null,
            higherIsBetter: true,
            nameAr: b.nameAr,
            nameEn: b.nameEn,
            headingKey: b.headingId,
            headingNameAr: b.headingNameAr,
            headingNameEn: b.headingNameEn,
            skillActive: true,
          })),
        ]);
        this.touch();
      });
  }

  protected addNew(): void {
    const options = this.options();
    if (!options) return;
    this.dialog
      .open(NewMetricDialog, { ...WIDE_DIALOG, data: { options, scaleId: this.defaultScaleId() } })
      .afterClosed()
      .subscribe((row: MetricRow | undefined) => {
        if (!row) return;
        this.rows.update((list) => [...list, row]);
        this.touch();
      });
  }

  protected save(): void {
    this.busy.set(true);
    this.error.set(null);
    this.api.setMetrics(this.diagnosisId(), metricInputs(this.rows())).subscribe({
      next: (items) => {
        this.busy.set(false);
        this.rows.set(items.map(rowOf));
        this.dirty.set(false);
        this.notifications.success('diagnosis.saved');
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}

interface BankDialogData {
  domains: { id: string; nameAr: string; nameEn: string }[];
  taken: string[];
}

/** Searches the metric bank (Catalog skills) and picks one or more. Shows where each is already used. */
@Component({
  selector: 'app-dx-metric-bank-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    DxPairPipe,
    Tag,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
    MatIcon,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.metrics.addFromBank' | transloco }}</h2>
    <mat-dialog-content>
      <div class="toolbar">
        <mat-form-field class="grow">
          <mat-icon matPrefix svgIcon="search" />
          <input
            matInput
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            [attr.aria-label]="'common.search' | transloco"
            [placeholder]="'diagnosis.metrics.searchBank' | transloco"
          />
        </mat-form-field>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'diagnosis.metrics.domain' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="domainId()"
              (ngModelChange)="domainId.set($event)"
              [aria-label]="'diagnosis.metrics.domain' | transloco"
            >
              <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
              @for (d of data.domains; track d.id) {
                <mat-option [value]="d.id">{{ d | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      </div>
      <ul class="bank">
        @for (b of results(); track b.skillId) {
          <li>
            <mat-checkbox
              [disabled]="data.taken.includes(b.skillId)"
              [checked]="picked().has(b.skillId) || data.taken.includes(b.skillId)"
              (change)="toggle(b, $event.checked)"
            >
              {{ b | localName }}
            </mat-checkbox>
            <span class="muted">{{ b | dxPair: 'heading' }}</span>
            @if (b.inCore) {
              <app-tag tone="primary">{{ 'diagnosis.metrics.inCore' | transloco }}</app-tag>
            }
            @if (b.diagnosisIds.length) {
              <app-tag tone="neutral">
                {{ 'diagnosis.metrics.usedBy' | transloco: { count: b.diagnosisIds.length } }}
              </app-tag>
            }
          </li>
        } @empty {
          <li class="muted">{{ 'diagnosis.metrics.bankEmpty' | transloco }}</li>
        }
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [disabled]="!picked().size"
        (click)="ref.close([...picked().values()])"
      >
        {{ 'diagnosis.metrics.addPicked' | transloco: { count: picked().size } }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .bank {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .bank li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding-block: 4px;
      border-block-end: 1px solid var(--color-border);
    }
  `,
})
export class MetricBankDialog {
  private readonly api = inject(DiagnosisApi);
  protected readonly data = inject<BankDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<MetricBankDialog, BankItem[]>);
  protected readonly search = signal('');
  protected readonly domainId = signal<string | null>(null);
  protected readonly picked = signal(new Map<string, BankItem>());
  protected readonly results = toSignal(
    combineLatest([toObservable(this.search), toObservable(this.domainId)]).pipe(
      debounceTime(250),
      switchMap(([search, domainId]) =>
        this.api.metricBank(search.trim(), domainId, 50).pipe(catchError(() => of([]))),
      ),
    ),
    { initialValue: [] as BankItem[] },
  );

  protected toggle(b: BankItem, on: boolean): void {
    const next = new Map(this.picked());
    if (on) next.set(b.skillId, b);
    else next.delete(b.skillId);
    this.picked.set(next);
  }
}

interface NewMetricData {
  options: MetricOptions;
  scaleId: string | null;
}

/** A new metric: a new Catalog skill under an existing heading, or under a new heading of a domain. */
@Component({
  selector: 'app-dx-new-metric-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.metrics.addNew' | transloco }}</h2>
    <mat-dialog-content>
      <div class="form-grid">
        <div class="stack">
          <label class="filter-label" for="nm-ar"
            >{{ 'diagnosis.fields.nameAr' | transloco }} *</label
          >
          <mat-form-field
            ><input matInput id="nm-ar" dir="rtl" maxlength="300" [(ngModel)]="m.nameAr"
          /></mat-form-field>
        </div>
        <div class="stack">
          <label class="filter-label" for="nm-en"
            >{{ 'diagnosis.fields.nameEn' | transloco }} *</label
          >
          <mat-form-field
            ><input matInput id="nm-en" dir="ltr" maxlength="300" [(ngModel)]="m.nameEn"
          /></mat-form-field>
        </div>
        <div class="stack">
          <label class="filter-label" for="nm-oar">{{
            'diagnosis.metrics.observableAr' | transloco
          }}</label>
          <mat-form-field>
            <textarea
              matInput
              id="nm-oar"
              dir="rtl"
              rows="2"
              [(ngModel)]="m.observableBehaviorAr"
            ></textarea>
          </mat-form-field>
        </div>
        <div class="stack">
          <label class="filter-label" for="nm-oen">{{
            'diagnosis.metrics.observableEn' | transloco
          }}</label>
          <mat-form-field>
            <textarea
              matInput
              id="nm-oen"
              dir="ltr"
              rows="2"
              [(ngModel)]="m.observableBehaviorEn"
            ></textarea>
          </mat-form-field>
        </div>
        <div class="stack">
          <span class="filter-label" id="nm-domain"
            >{{ 'diagnosis.metrics.domain' | transloco }} *</span
          >
          <mat-form-field>
            <mat-select
              aria-labelledby="nm-domain"
              [(ngModel)]="m.domainId"
              (ngModelChange)="m.headingId = null"
            >
              @for (d of data.options.domains; track d.id) {
                <mat-option [value]="d.id">{{ d | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="stack">
          <span class="filter-label" id="nm-heading"
            >{{ 'diagnosis.metrics.heading' | transloco }} *</span
          >
          <mat-form-field>
            <mat-select
              aria-labelledby="nm-heading"
              [(ngModel)]="m.headingId"
              [disabled]="newHeading"
            >
              @for (h of headings(); track h.id) {
                <mat-option [value]="h.id">{{ h | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-checkbox [(ngModel)]="newHeading">{{
            'diagnosis.metrics.newHeading' | transloco
          }}</mat-checkbox>
        </div>
        @if (newHeading) {
          <div class="stack">
            <label class="filter-label" for="nm-har"
              >{{ 'diagnosis.metrics.headingAr' | transloco }} *</label
            >
            <mat-form-field
              ><input
                matInput
                id="nm-har"
                dir="rtl"
                maxlength="200"
                [(ngModel)]="m.newHeadingNameAr"
            /></mat-form-field>
          </div>
          <div class="stack">
            <label class="filter-label" for="nm-hen"
              >{{ 'diagnosis.metrics.headingEn' | transloco }} *</label
            >
            <mat-form-field
              ><input
                matInput
                id="nm-hen"
                dir="ltr"
                maxlength="200"
                [(ngModel)]="m.newHeadingNameEn"
            /></mat-form-field>
          </div>
        }
        <div class="stack">
          <span class="filter-label" id="nm-scale">{{
            'diagnosis.metrics.scale' | transloco
          }}</span>
          <mat-form-field>
            <mat-select aria-labelledby="nm-scale" [(ngModel)]="scaleId">
              <mat-option [value]="null">{{
                'diagnosis.metrics.numberOnly' | transloco
              }}</mat-option>
              @for (s of data.options.scales; track s.id) {
                <mat-option [value]="s.id">{{ s | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="stack">
          <span class="filter-label" id="nm-disc">{{
            'diagnosis.metrics.discipline' | transloco
          }}</span>
          <mat-form-field>
            <mat-select aria-labelledby="nm-disc" [(ngModel)]="discipline">
              @for (d of disciplines; track d) {
                <mat-option [value]="d">{{ 'diagnosis.disciplines.' + d | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="stack">
          <span class="filter-label" id="nm-resp">{{
            'diagnosis.metrics.respondent' | transloco
          }}</span>
          <mat-form-field>
            <mat-select aria-labelledby="nm-resp" [(ngModel)]="respondent">
              @for (d of respondents; track d) {
                <mat-option [value]="d">{{ 'diagnosis.respondents.' + d | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button matButton="filled" type="button" [disabled]="!valid()" (click)="add()">
        {{ 'diagnosis.metrics.add' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class NewMetricDialog {
  protected readonly data = inject<NewMetricData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<NewMetricDialog, MetricRow>);
  protected readonly disciplines = DISCIPLINES;
  protected readonly respondents = RESPONDENTS;
  protected m: NewMetricInput = { nameAr: '', nameEn: '', domainId: null, headingId: null };
  protected newHeading = false;
  protected scaleId = this.data.scaleId;
  protected discipline: Discipline = 'SpecialEducation';
  protected respondent: Respondent = 'Staff';

  protected headings() {
    return this.data.options.headings.filter(
      (h) => !this.m.domainId || h.domainId === this.m.domainId,
    );
  }

  protected valid(): boolean {
    const m = this.m;
    if (!m.nameAr.trim() || !m.nameEn.trim()) return false;
    return this.newHeading
      ? !!m.domainId && !!m.newHeadingNameAr?.trim() && !!m.newHeadingNameEn?.trim()
      : !!m.headingId;
  }

  protected add(): void {
    const m = this.m;
    const heading = this.data.options.headings.find((h) => h.id === m.headingId);
    const newMetric: NewMetricInput = this.newHeading
      ? { ...m, headingId: null }
      : { ...m, newHeadingNameAr: null, newHeadingNameEn: null, domainId: null };
    this.ref.close({
      skillId: null,
      newMetric,
      scaleId: this.scaleId,
      discipline: this.discipline,
      subjectId: null,
      respondent: this.respondent,
      required: true,
      threshold: null,
      higherIsBetter: true,
      nameAr: m.nameAr,
      nameEn: m.nameEn,
      headingKey: this.newHeading ? `new:${m.newHeadingNameEn}` : (m.headingId ?? ''),
      headingNameAr: this.newHeading ? (m.newHeadingNameAr ?? '') : (heading?.nameAr ?? ''),
      headingNameEn: this.newHeading ? (m.newHeadingNameEn ?? '') : (heading?.nameEn ?? ''),
      skillActive: true,
    });
  }
}
