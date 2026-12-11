import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, PageHeader } from '@shared';
import { Observable } from 'rxjs';
import {
  DisciplineItem,
  DomainDisciplineItem,
  EVALUATION_PURPOSES,
  EvaluationPurpose,
  EvaluationTypeItem,
  RATING_MAX,
  RATING_MIN,
  RatingLevel,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DIALOG, DX_STYLES, DxPairPipe, DxStatusTag, diagnosisErrorKey } from '../ui/diagnosis-ui';

type Kind = 'discipline' | 'type';
type LookupItem = DisciplineItem | EvaluationTypeItem;

/** True when every number from 0 to 10 has a meaning in both languages. */
export function ratingComplete(levels: readonly RatingLevel[]): boolean {
  for (let v = RATING_MIN; v <= RATING_MAX; v++) {
    const l = levels.find((x) => x.value === v);
    if (!l || !l.meaningAr.trim() || !l.meaningEn.trim()) return false;
  }
  return true;
}

/**
 * The editable lookups of evaluations (revision 2: B1, Q1, Q2): disciplines, evaluation types, the
 * meaning of each rating number with the default weak-point line, and the discipline each Catalog
 * domain goes to by default.
 */
@Component({
  selector: 'app-dx-evaluation-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    DxPairPipe,
    DxStatusTag,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.setup.title' | transloco"
      [subtitle]="'diagnosis.setup.subtitle' | transloco"
    />

    @for (list of lists; track list.kind) {
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">{{ list.titleKey | transloco }}</h2>
          <span class="spacer"></span>
          @if (canManage()) {
            <button matButton="outlined" type="button" (click)="edit(list.kind, null)">
              <mat-icon svgIcon="add" /> {{ 'diagnosis.setup.add' | transloco }}
            </button>
          }
        </div>
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col" style="inline-size: 8rem">
                  {{ 'diagnosis.fields.code' | transloco }}
                </th>
                <th scope="col">{{ 'diagnosis.fields.name' | transloco }}</th>
                <th scope="col">
                  {{
                    (list.kind === 'type'
                      ? 'diagnosis.setup.purpose'
                      : 'diagnosis.setup.needsSubject'
                    ) | transloco
                  }}
                </th>
                <th scope="col" style="inline-size: 8rem">
                  {{ 'diagnosis.fields.status' | transloco }}
                </th>
                @if (canManage()) {
                  <th scope="col" class="actions">
                    <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (i of list.items(); track i.id; let first = $first, last = $last) {
                <tr>
                  <td dir="ltr" class="mono">{{ i.code }}</td>
                  <td>{{ i | dxPair }}</td>
                  <td>{{ detail(i) | transloco }}</td>
                  <td><app-dx-status [status]="i.isActive ? 'Active' : 'Inactive'" /></td>
                  @if (canManage()) {
                    <td class="actions">
                      <button
                        matIconButton
                        type="button"
                        [disabled]="first"
                        (click)="move(list.kind, i, -1)"
                        [attr.aria-label]="'diagnosis.common.moveUp' | transloco"
                        [matTooltip]="'diagnosis.common.moveUp' | transloco"
                      >
                        <mat-icon svgIcon="arrow_upward" />
                      </button>
                      <button
                        matIconButton
                        type="button"
                        [disabled]="last"
                        (click)="move(list.kind, i, 1)"
                        [attr.aria-label]="'diagnosis.common.moveDown' | transloco"
                        [matTooltip]="'diagnosis.common.moveDown' | transloco"
                      >
                        <mat-icon svgIcon="arrow_downward" />
                      </button>
                      <button
                        matIconButton
                        type="button"
                        (click)="edit(list.kind, i)"
                        [attr.aria-label]="'diagnosis.common.edit' | transloco"
                        [matTooltip]="'diagnosis.common.edit' | transloco"
                      >
                        <mat-icon svgIcon="edit" />
                      </button>
                      <button matButton type="button" (click)="toggle(list.kind, i)">
                        {{
                          (i.isActive ? 'diagnosis.common.deactivate' : 'diagnosis.common.activate')
                            | transloco
                        }}
                      </button>
                      @if (!i.inUse) {
                        <button
                          matIconButton
                          type="button"
                          (click)="remove(list.kind, i)"
                          [attr.aria-label]="'common.remove' | transloco"
                          [matTooltip]="'common.remove' | transloco"
                        >
                          <mat-icon svgIcon="delete" />
                        </button>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{{ 'diagnosis.setup.rating' | transloco }}</h2>
        <span class="spacer"></span>
        @if (canManage()) {
          <button
            matButton="filled"
            type="button"
            [disabled]="!ratingComplete(levels())"
            (click)="saveLevels()"
          >
            {{ 'common.save' | transloco }}
          </button>
        }
      </div>
      <p class="muted">{{ 'diagnosis.setup.ratingHint' | transloco }}</p>
      <div class="weak-line">
        <span class="filter-label" id="setup-weak">{{
          'diagnosis.setup.weakLine' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            aria-labelledby="setup-weak"
            [disabled]="!canSetLine()"
            [ngModel]="weakBelow()"
            (ngModelChange)="setWeakBelow($event)"
          >
            @for (n of lineValues; track n) {
              <mat-option [value]="n">{{ 'diagnosis.setup.below' | transloco: { n } }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (!canSetLine()) {
          <span class="muted">{{ 'diagnosis.setup.weakLineSchoolWide' | transloco }}</span>
        }
      </div>
      <div class="dx-wrap">
        <table class="dx">
          <thead>
            <tr>
              <th scope="col" class="num" style="inline-size: 5rem">
                {{ 'diagnosis.setup.number' | transloco }}
              </th>
              <th scope="col">{{ 'diagnosis.setup.meaningAr' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.setup.meaningEn' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (l of levels(); track l.value) {
              <tr [class.weak]="l.value < weakBelow()">
                <td class="num">{{ l.value }}</td>
                <td>
                  @if (canManage()) {
                    <mat-form-field class="dense">
                      <input
                        matInput
                        dir="rtl"
                        maxlength="200"
                        [attr.aria-label]="
                          ('diagnosis.setup.meaningAr' | transloco) + ' ' + l.value
                        "
                        [(ngModel)]="l.meaningAr"
                      />
                    </mat-form-field>
                  } @else {
                    {{ l.meaningAr }}
                  }
                </td>
                <td>
                  @if (canManage()) {
                    <mat-form-field class="dense">
                      <input
                        matInput
                        dir="ltr"
                        maxlength="200"
                        [attr.aria-label]="
                          ('diagnosis.setup.meaningEn' | transloco) + ' ' + l.value
                        "
                        [(ngModel)]="l.meaningEn"
                      />
                    </mat-form-field>
                  } @else {
                    {{ l.meaningEn }}
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{{ 'diagnosis.setup.domains' | transloco }}</h2>
        <span class="spacer"></span>
        @if (canManage()) {
          <button matButton="filled" type="button" (click)="saveDomains()">
            {{ 'common.save' | transloco }}
          </button>
        }
      </div>
      <p class="muted">{{ 'diagnosis.setup.domainsHint' | transloco }}</p>
      <div class="dx-wrap">
        <table class="dx">
          <thead>
            <tr>
              <th scope="col" style="inline-size: 8rem">
                {{ 'diagnosis.fields.code' | transloco }}
              </th>
              <th scope="col">{{ 'diagnosis.setup.domain' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.setup.discipline' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (d of domains(); track d.domainId) {
              <tr>
                <td dir="ltr" class="mono">{{ d.domainCode }}</td>
                <td>{{ d | dxPair: 'domain' }}</td>
                <td>
                  <mat-form-field class="dense">
                    <mat-select
                      [attr.aria-label]="d | dxPair: 'domain'"
                      [disabled]="!canManage()"
                      [(ngModel)]="d.disciplineId"
                    >
                      <mat-option [value]="null">—</mat-option>
                      @for (x of activeDisciplines(); track x.id) {
                        <mat-option [value]="x.id">{{ x | dxPair }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: [
    DX_STYLES,
    `
      .weak-line {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .dense {
        inline-size: 100%;
      }
      tr.weak td:first-child {
        color: var(--color-danger, #b3261e);
        font-weight: 600;
      }
    `,
  ],
})
export class EvaluationSetup {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  protected readonly disciplines = signal<DisciplineItem[]>([]);
  protected readonly types = signal<EvaluationTypeItem[]>([]);
  protected readonly levels = signal<RatingLevel[]>([]);
  protected readonly weakBelow = signal(RATING_MIN);
  protected readonly domains = signal<DomainDisciplineItem[]>([]);
  protected readonly activeDisciplines = computed(() =>
    this.disciplines().filter((d) => d.isActive),
  );
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));
  /** Only a school-wide approver changes the default line (decided 2026-12-11); the API says who that is. */
  protected readonly canSetLine = signal(false);
  protected readonly lineValues = Array.from({ length: RATING_MAX }, (_, i) => i + 1);
  protected readonly ratingComplete = ratingComplete;
  protected readonly lists: {
    kind: Kind;
    titleKey: string;
    items: () => LookupItem[];
  }[] = [
    { kind: 'discipline', titleKey: 'diagnosis.setup.disciplines', items: this.disciplines },
    { kind: 'type', titleKey: 'diagnosis.setup.types', items: this.types },
  ];

  constructor() {
    this.loadLists();
    this.api.rating().subscribe((r) => {
      this.levels.set(r.levels.map((l) => ({ ...l })));
      this.weakBelow.set(r.weakBelow);
      this.canSetLine.set(r.canSetDefault);
    });
    this.api.domainDisciplines().subscribe((d) => this.domains.set(d.map((x) => ({ ...x }))));
  }

  private loadLists(): void {
    this.api.disciplines(true).subscribe((x) => this.disciplines.set(x));
    this.api.evaluationTypes(true).subscribe((x) => this.types.set(x));
  }

  private fail = (e: ApiError) => {
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  };

  private done = {
    next: () => {
      this.notifications.success('diagnosis.saved');
      this.loadLists();
    },
    error: this.fail,
  };

  protected detail(i: LookupItem): string {
    if ('purpose' in i) return 'diagnosis.purposes.' + i.purpose;
    return i.needsSubject ? 'diagnosis.common.yes' : 'diagnosis.common.no';
  }

  protected edit(kind: Kind, item: LookupItem | null): void {
    this.dialog
      .open(LookupDialog, { ...DIALOG, data: { kind, item } })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.loadLists();
      });
  }

  protected move(kind: Kind, item: LookupItem, delta: number): void {
    const ids = (kind === 'type' ? this.types() : this.disciplines()).map((x) => x.id);
    const i = ids.indexOf(item.id);
    [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]];
    const call =
      kind === 'type' ? this.api.reorderEvaluationTypes(ids) : this.api.reorderDisciplines(ids);
    call.subscribe(this.done);
  }

  protected toggle(kind: Kind, item: LookupItem): void {
    const call: Observable<unknown> =
      kind === 'type'
        ? this.api.setEvaluationTypeStatus(item.id, !item.isActive)
        : this.api.setDisciplineStatus(item.id, !item.isActive);
    call.subscribe(this.done);
  }

  protected async remove(kind: Kind, item: LookupItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.setup.deleteTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (!ok) return;
    const call =
      kind === 'type' ? this.api.deleteEvaluationType(item.id) : this.api.deleteDiscipline(item.id);
    call.subscribe(this.done);
  }

  protected saveLevels(): void {
    this.api.setRatingLevels(this.levels()).subscribe({
      next: (r) => {
        this.levels.set(r.levels.map((l) => ({ ...l })));
        this.notifications.success('diagnosis.saved');
      },
      error: this.fail,
    });
  }

  protected setWeakBelow(n: number): void {
    const before = this.weakBelow();
    this.weakBelow.set(n);
    this.api.setWeakBelow(n).subscribe({
      next: () => this.notifications.success('diagnosis.saved'),
      error: (e: ApiError) => {
        this.weakBelow.set(before);
        this.fail(e);
      },
    });
  }

  protected saveDomains(): void {
    const items = this.domains().map((d) => ({
      domainId: d.domainId,
      disciplineId: d.disciplineId,
    }));
    this.api.setDomainDisciplines(items).subscribe({
      next: (d) => {
        this.domains.set(d.map((x) => ({ ...x })));
        this.notifications.success('diagnosis.saved');
      },
      error: this.fail,
    });
  }
}

interface LookupDialogData {
  kind: Kind;
  item: LookupItem | null;
}

/** Adds or edits a discipline or an evaluation type. The code cannot change once saved. */
@Component({
  selector: 'app-dx-lookup-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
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
    <h2 mat-dialog-title>
      {{ (data.item ? 'diagnosis.setup.edit' : 'diagnosis.setup.add') | transloco }}
    </h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <div class="stack">
        <label class="filter-label" for="lk-code"
          >{{ 'diagnosis.fields.code' | transloco }} *</label
        >
        <mat-form-field>
          <input
            matInput
            id="lk-code"
            dir="ltr"
            maxlength="50"
            [disabled]="!!data.item"
            [(ngModel)]="code"
          />
        </mat-form-field>
        <label class="filter-label" for="lk-ar"
          >{{ 'diagnosis.fields.nameAr' | transloco }} *</label
        >
        <mat-form-field>
          <input matInput id="lk-ar" dir="rtl" maxlength="200" [(ngModel)]="nameAr" />
        </mat-form-field>
        <label class="filter-label" for="lk-en"
          >{{ 'diagnosis.fields.nameEn' | transloco }} *</label
        >
        <mat-form-field>
          <input matInput id="lk-en" dir="ltr" maxlength="200" [(ngModel)]="nameEn" />
        </mat-form-field>
        @if (data.kind === 'type') {
          <span class="filter-label" id="lk-purpose">{{
            'diagnosis.setup.purpose' | transloco
          }}</span>
          <mat-form-field>
            <mat-select aria-labelledby="lk-purpose" [disabled]="!!data.item" [(ngModel)]="purpose">
              @for (p of purposes; track p) {
                <mat-option [value]="p">{{ 'diagnosis.purposes.' + p | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <p class="muted">{{ 'diagnosis.setup.purposeHint' | transloco }}</p>
        } @else {
          <mat-checkbox [(ngModel)]="needsSubject">{{
            'diagnosis.setup.needsSubject' | transloco
          }}</mat-checkbox>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button matButton="filled" type="button" [disabled]="busy() || !valid()" (click)="save()">
        {{ 'common.save' | transloco }}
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
export class LookupDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject(MatDialogRef<LookupDialog, boolean>);
  protected readonly data = inject<LookupDialogData>(MAT_DIALOG_DATA);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly purposes = EVALUATION_PURPOSES;
  protected code = this.data.item?.code ?? '';
  protected nameAr = this.data.item?.nameAr ?? '';
  protected nameEn = this.data.item?.nameEn ?? '';
  protected purpose: EvaluationPurpose =
    this.data.item && 'purpose' in this.data.item ? this.data.item.purpose : 'Other';
  protected needsSubject =
    !!this.data.item && 'needsSubject' in this.data.item && this.data.item.needsSubject;

  protected valid(): boolean {
    return !!this.code.trim() && !!this.nameAr.trim() && !!this.nameEn.trim();
  }

  protected save(): void {
    const item = this.data.item;
    const base = { code: this.code.trim(), nameAr: this.nameAr.trim(), nameEn: this.nameEn.trim() };
    let call: Observable<unknown>;
    if (this.data.kind === 'type') {
      const input = { ...base, purpose: this.purpose };
      call = item
        ? this.api.updateEvaluationType(item.id, input, item.version)
        : this.api.createEvaluationType(input);
    } else {
      const specializationId = item && 'specializationId' in item ? item.specializationId : null;
      const input = { ...base, needsSubject: this.needsSubject, specializationId };
      call = item
        ? this.api.updateDiscipline(item.id, input, item.version)
        : this.api.createDiscipline(input);
    }
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
