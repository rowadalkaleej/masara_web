import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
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
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AuditTable,
  ConfirmService,
  DataTable,
  DataTableColumn,
  DefinitionApis,
  DefinitionSummary,
  EmptyState,
  FormField,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Tag,
  TagTone,
  apiErrorKey,
  applyDefinitionErrors,
  inlineApiErrorKey,
  translationChanges,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import {
  catchError,
  combineLatest,
  debounceTime,
  firstValueFrom,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import {
  AcademicYearItem,
  GroupDetails,
  GroupInput,
  GroupItem,
  GroupStatus,
  Page,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { definitionNames } from '../ui/branch-scope';

export const GROUP_TONE: Record<GroupStatus, TagTone> = {
  Planned: 'primary',
  Active: 'success',
  Closed: 'neutral',
};

const EMPTY: Page<GroupItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

function localName(row: { nameAr: string; nameEn: string } | undefined, lang: string): string {
  return row ? (lang === 'ar' ? row.nameAr : row.nameEn) : '—';
}

interface CopyDialogData {
  years: AcademicYearItem[];
  sourceYearId: string | null;
  groups: GroupItem[];
}

interface CopyDialogResult {
  targetAcademicYearId: string;
  groupIds: string[];
}

/** Copy groups to another academic year (FR-EDU-104): pick the target year and the groups. */
@Component({
  selector: 'app-copy-groups-dialog',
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
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'education.groups.copy' | transloco }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'education.groups.copyHint' | transloco }}</p>
      <mat-form-field class="full">
        <mat-select
          [ngModel]="target()"
          (ngModelChange)="target.set($event)"
          [placeholder]="'education.groups.targetYear' | transloco"
          [attr.aria-label]="'education.groups.targetYear' | transloco"
        >
          @for (y of targets; track y.id) {
            <mat-option [value]="y.id">{{ y | localName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-checkbox
        [checked]="allSelected()"
        [indeterminate]="someSelected()"
        (change)="toggleAll($event.checked)"
      >
        {{ 'education.groups.selectAll' | transloco }}
      </mat-checkbox>
      <ul class="list">
        @for (g of data.groups; track g.id) {
          <li>
            <mat-checkbox [checked]="selected().has(g.id)" (change)="toggle(g.id, $event.checked)">
              <span dir="ltr" class="mono">{{ g.code }}</span> · {{ g | localName }}
            </mat-checkbox>
          </li>
        }
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [disabled]="!target() || !selected().size"
        (click)="submit()"
      >
        {{ 'education.groups.copy' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .full {
      inline-size: 100%;
    }
    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-block-size: 40vh;
      overflow: auto;
    }
  `,
})
export class CopyGroupsDialog {
  private readonly ref = inject(MatDialogRef<CopyGroupsDialog, CopyDialogResult>);
  protected readonly data = inject<CopyDialogData>(MAT_DIALOG_DATA);
  protected readonly targets = this.data.years.filter(
    (y) => y.id !== this.data.sourceYearId && y.status !== 'Archived',
  );
  protected readonly target = signal<string | null>(null);
  protected readonly selected = signal(new Set(this.data.groups.map((g) => g.id)));
  protected readonly allSelected = computed(() => this.selected().size === this.data.groups.length);
  protected readonly someSelected = computed(() => this.selected().size > 0 && !this.allSelected());

  protected toggle(id: string, on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAll(on: boolean): void {
    this.selected.set(new Set(on ? this.data.groups.map((g) => g.id) : []));
  }

  protected submit(): void {
    const target = this.target();
    if (target) this.ref.close({ targetAcademicYearId: target, groupIds: [...this.selected()] });
  }
}

/** Groups of the active branch for a year (BR-EDU-010). */
@Component({
  selector: 'app-groups-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    Tag,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'education.groups.title' | transloco"
      [subtitle]="
        branch() ? (branch()! | localName) : ('education.branchCalendar.noBranch' | transloco)
      "
    >
      <div actions class="actions">
        @if (canManage() && branch()) {
          <button
            matButton="outlined"
            type="button"
            [disabled]="!result().items.length"
            (click)="copy()"
          >
            <mat-icon svgIcon="content_copy" /> {{ 'education.groups.copy' | transloco }}
          </button>
          <a matButton="filled" routerLink="new" [queryParams]="{ year: year() }">
            <mat-icon svgIcon="add" /> {{ 'education.groups.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'definitions.list.search' | transloco"
        />
      </mat-form-field>
      <mat-form-field>
        <mat-select
          [ngModel]="year()"
          (ngModelChange)="year.set($event)"
          [attr.aria-label]="'education.fields.academicYear' | transloco"
          [placeholder]="'education.fields.academicYear' | transloco"
        >
          <mat-option [value]="null">{{ 'education.groups.allYears' | transloco }}</mat-option>
          @for (y of years(); track y.id) {
            <mat-option [value]="y.id">{{ y | localName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field>
        <mat-select
          [ngModel]="status()"
          (ngModelChange)="status.set($event)"
          [attr.aria-label]="'definitions.fields.status' | transloco"
          [placeholder]="'definitions.fields.status' | transloco"
        >
          <mat-option [value]="null">{{ 'definitions.list.allStatuses' | transloco }}</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{ 'education.groups.status.' + s | transloco }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="loading()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <a [routerLink]="row.id" dir="ltr" class="mono">{{ row.code }}</a>
          }
          @case ('name') {
            {{ row | localName }}
          }
          @case ('type') {
            {{ name(types(), row.groupTypeId) }}
          }
          @case ('program') {
            {{ row.programId ? name(programs(), row.programId) : '—' }}
          }
          @case ('grade') {
            {{
              row.gradeId
                ? name(grades(), row.gradeId)
                : row.stageId
                  ? name(stages(), row.stageId)
                  : '—'
            }}
          }
          @case ('year') {
            {{ yearName(row.academicYearId) }}
          }
          @case ('status') {
            <app-tag [tone]="$any(tone)[row.status]">{{
              'education.groups.status.' + row.status | transloco
            }}</app-tag>
          }
          @default {
            {{ row[column.field] }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'definitions.list.empty' | transloco" />
    </app-data-table>
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class GroupsList {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly tone = GROUP_TONE;
  protected readonly statuses: GroupStatus[] = ['Planned', 'Active', 'Closed'];
  protected readonly branch = this.context.activeBranch;
  protected readonly search = signal('');
  protected readonly year = signal<string | null>(null);
  protected readonly status = signal<GroupStatus | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  private readonly reload = signal(0);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.groupsManage));
  private readonly translations = translationChanges();
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as AcademicYearItem[]))),
    {
      initialValue: [] as AcademicYearItem[],
    },
  );
  protected readonly types = toSignal(definitionNames(this.apis, 'education.group_type'), {
    initialValue: new Map(),
  });
  protected readonly programs = toSignal(definitionNames(this.apis, 'education.program'), {
    initialValue: new Map(),
  });
  protected readonly stages = toSignal(definitionNames(this.apis, 'education.stage'), {
    initialValue: new Map(),
  });
  protected readonly grades = toSignal(definitionNames(this.apis, 'education.grade'), {
    initialValue: new Map(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '8rem' },
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'year', header: t('education.fields.academicYear') },
      { field: 'type', header: t('education.fields.groupType') },
      { field: 'program', header: t('education.fields.program') },
      { field: 'grade', header: t('education.fields.gradeOrStage') },
      { field: 'capacity', header: t('education.fields.capacity'), width: '7rem' },
      { field: 'status', header: t('definitions.fields.status'), width: '9rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.search),
      toObservable(this.year),
      toObservable(this.status),
      toObservable(this.paging),
      toObservable(this.reload),
    ]).pipe(
      debounceTime(250),
      switchMap(([branchId, search, academicYearId, status, paging]) => {
        if (!branchId) return of(EMPTY);
        this.loading.set(true);
        return this.api
          .groups({ branchId, academicYearId, status, search: search.trim(), ...paging })
          .pipe(
            catchError(() => of(EMPTY)),
            map((p) => {
              this.loading.set(false);
              return p;
            }),
          );
      }),
      startWith(EMPTY),
    ),
    { requireSync: true },
  );

  protected name(names: Map<string, DefinitionSummary>, id: string): string {
    return localName(names.get(id), this.lang());
  }

  protected yearName(id: string): string {
    return localName(
      this.years().find((y) => y.id === id),
      this.lang(),
    );
  }

  protected async copy(): Promise<void> {
    const branchId = this.context.activeBranchId();
    if (!branchId) return;
    const ref = this.dialog.open<CopyGroupsDialog, CopyDialogData, CopyDialogResult>(
      CopyGroupsDialog,
      {
        data: { years: this.years(), sourceYearId: this.year(), groups: this.result().items },
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    const input = await firstValueFrom(ref.afterClosed());
    if (!input) return;
    this.api.copyGroups(branchId, input.targetAcademicYearId, input.groupIds).subscribe({
      next: (r) => {
        this.notifications.success('education.groups.copied', {
          created: r.created.length,
          skipped: r.skippedCodes.length,
        });
        this.year.set(input.targetAcademicYearId);
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key, e.args);
      },
    });
  }
}

/** Create or edit a group of the active branch. */
@Component({
  selector: 'app-group-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    DefinitionPicker,
    LocalNamePipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="(id() ? 'education.groups.edit' : 'education.groups.new') | transloco"
    />
    <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @for (w of warnings(); track w) {
        <div class="alert alert-warning" role="status">
          {{ warningKey(w) | transloco }}
        </div>
      }
      <div class="form-grid">
        <app-form-field
          [label]="'education.fields.academicYear' | transloco"
          for="academicYearId"
          [required]="true"
          [control]="form.controls.academicYearId"
        >
          <mat-form-field>
            <mat-select
              id="academicYearId"
              aria-labelledby="academicYearId-label"
              formControlName="academicYearId"
            >
              @for (y of years(); track y.id) {
                <mat-option [value]="y.id">{{ y | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'definitions.fields.code' | transloco"
          for="code"
          [required]="true"
          [control]="form.controls.code"
        >
          <mat-form-field
            ><input matInput id="code" formControlName="code" dir="ltr" (input)="upper()"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'definitions.fields.nameAr' | transloco"
          for="nameAr"
          [required]="true"
          [control]="form.controls.nameAr"
        >
          <mat-form-field
            ><input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'definitions.fields.nameEn' | transloco"
          for="nameEn"
          [required]="true"
          [control]="form.controls.nameEn"
        >
          <mat-form-field
            ><input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.groupType' | transloco"
          for="groupTypeId"
          [required]="true"
          [control]="form.controls.groupTypeId"
        >
          <app-definition-picker
            inputId="groupTypeId"
            formControlName="groupTypeId"
            type="education.group_type"
            [label]="'education.fields.groupType' | transloco"
          />
        </app-form-field>
        <app-form-field
          [label]="'education.fields.program' | transloco"
          for="programId"
          [control]="form.controls.programId"
        >
          <app-definition-picker
            inputId="programId"
            formControlName="programId"
            type="education.program"
            [label]="'education.fields.program' | transloco"
          />
        </app-form-field>
        <app-form-field
          [label]="'education.fields.stage' | transloco"
          for="stageId"
          [control]="form.controls.stageId"
        >
          <app-definition-picker
            inputId="stageId"
            formControlName="stageId"
            type="education.stage"
            [label]="'education.fields.stage' | transloco"
          />
        </app-form-field>
        <app-form-field
          [label]="'education.fields.grade' | transloco"
          for="gradeId"
          [control]="form.controls.gradeId"
          [hint]="'education.groups.gradeHint' | transloco"
        >
          <app-definition-picker
            inputId="gradeId"
            formControlName="gradeId"
            type="education.grade"
            [parentId]="stageId()"
            [label]="'education.fields.grade' | transloco"
          />
        </app-form-field>
        <app-form-field
          [label]="'education.fields.capacity' | transloco"
          for="capacity"
          [required]="true"
          [control]="form.controls.capacity"
        >
          <mat-form-field
            ><input matInput id="capacity" type="number" min="1" formControlName="capacity"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.defaultFacility' | transloco"
          for="defaultFacilityId"
          [control]="form.controls.defaultFacilityId"
        >
          <mat-form-field>
            <mat-select
              id="defaultFacilityId"
              aria-labelledby="defaultFacilityId-label"
              formControlName="defaultFacilityId"
            >
              <mat-option [value]="null">—</mat-option>
              @for (f of facilities(); track f.id) {
                <mat-option [value]="f.id"
                  >{{ f.code }} · {{ f | localName }} ({{ f.capacity }})</mat-option
                >
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.ageMinMonths' | transloco"
          for="ageMin"
          [control]="form.controls.ageMinMonths"
        >
          <mat-form-field
            ><input matInput id="ageMin" type="number" min="0" formControlName="ageMinMonths"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.ageMaxMonths' | transloco"
          for="ageMax"
          [control]="form.controls.ageMaxMonths"
        >
          <mat-form-field
            ><input matInput id="ageMax" type="number" min="0" formControlName="ageMaxMonths"
          /></mat-form-field>
        </app-form-field>
      </div>
      <app-form-field
        [label]="'education.fields.domains' | transloco"
        for="domainIds"
        [control]="form.controls.domainIds"
      >
        <app-definition-picker
          inputId="domainIds"
          formControlName="domainIds"
          type="catalog.domain"
          [multiple]="true"
          [label]="'education.fields.domains' | transloco"
        />
      </app-form-field>
      <div class="form-grid">
        <app-form-field
          [label]="'definitions.fields.descriptionAr' | transloco"
          for="descriptionAr"
          [control]="form.controls.descriptionAr"
        >
          <mat-form-field>
            <textarea
              matInput
              id="descriptionAr"
              rows="2"
              formControlName="descriptionAr"
              dir="rtl"
            ></textarea>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'definitions.fields.descriptionEn' | transloco"
          for="descriptionEn"
          [control]="form.controls.descriptionEn"
        >
          <mat-form-field>
            <textarea
              matInput
              id="descriptionEn"
              rows="2"
              formControlName="descriptionEn"
              dir="ltr"
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </div>
      <div class="form-actions">
        <a matButton [routerLink]="id() ? ['/education/groups', id()] : '/education/groups'">{{
          'common.cancel' | transloco
        }}</a>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class GroupForm implements OnInit {
  private readonly api = inject(EducationApi);
  private readonly context = inject(BranchContextService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  readonly id = input<string>();
  /** Pre-selected academic year (query param `year`). */
  readonly year = input<string>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly warnings = signal<string[]>([]);
  protected readonly warningKey = apiErrorKey;
  private version = 0;

  protected readonly years = toSignal(
    this.api.years().pipe(
      map((ys) => ys.filter((y) => y.status !== 'Archived')),
      catchError(() => of([] as AcademicYearItem[])),
    ),
    { initialValue: [] as AcademicYearItem[] },
  );
  protected readonly facilities = toSignal(
    toObservable(this.context.activeBranchId).pipe(
      switchMap((branchId) =>
        branchId
          ? this.api.facilities({ branchId, status: 'Active', page: 1, pageSize: 200 }).pipe(
              map((p) => p.items),
              catchError(() => of([])),
            )
          : of([]),
      ),
    ),
    { initialValue: [] },
  );

  protected readonly form = new FormGroup({
    academicYearId: new FormControl<string | null>(null, Validators.required),
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Z0-9_-]{1,20}$/)],
    }),
    nameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    nameEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    groupTypeId: new FormControl<string | null>(null, Validators.required),
    programId: new FormControl<string | null>(null),
    stageId: new FormControl<string | null>(null),
    gradeId: new FormControl<string | null>(null),
    domainIds: new FormControl<string[]>([], { nonNullable: true }),
    ageMinMonths: new FormControl<number | null>(null, Validators.min(0)),
    ageMaxMonths: new FormControl<number | null>(null, Validators.min(0)),
    capacity: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    defaultFacilityId: new FormControl<string | null>(null),
    descriptionAr: new FormControl('', { nonNullable: true }),
    descriptionEn: new FormControl('', { nonNullable: true }),
  });

  protected readonly stageId = toSignal(this.form.controls.stageId.valueChanges, {
    initialValue: null,
  });

  ngOnInit(): void {
    const id = this.id();
    const branchId = this.context.activeBranchId();
    if (this.year()) this.form.controls.academicYearId.setValue(this.year()!);
    if (id && branchId) {
      this.form.controls.code.disable();
      this.form.controls.academicYearId.disable();
      this.api.group(branchId, id).subscribe((g) => this.show(g));
    }
  }

  protected upper(): void {
    const c = this.form.controls.code;
    if (c.value !== c.value.toUpperCase()) c.setValue(c.value.toUpperCase(), { emitEvent: false });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const branchId = this.context.activeBranchId();
    if (this.form.invalid || !branchId) return;
    const v = this.form.getRawValue();
    const num = (n: number | null) => (n === null || (n as unknown) === '' ? null : Number(n));
    const input: GroupInput = {
      academicYearId: v.academicYearId,
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      groupTypeId: v.groupTypeId,
      programId: v.programId,
      stageId: v.stageId,
      gradeId: v.gradeId,
      domainIds: v.domainIds,
      ageMinMonths: num(v.ageMinMonths),
      ageMaxMonths: num(v.ageMaxMonths),
      capacity: num(v.capacity),
      defaultFacilityId: v.defaultFacilityId,
      descriptionAr: v.descriptionAr.trim() || null,
      descriptionEn: v.descriptionEn.trim() || null,
    };
    const id = this.id();
    this.saving.set(true);
    this.error.set(null);
    (id
      ? this.api.updateGroup(branchId, id, input, this.version)
      : this.api.createGroup(branchId, { ...input, code: v.code })
    ).subscribe({
      next: (g) => {
        this.notifications.success('education.groups.saved');
        for (const w of g.warnings ?? []) this.notifications.warn(apiErrorKey(w));
        void this.router.navigate(['/education/groups', g.id]);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else if (e.code === 'common.concurrency_conflict' && id) {
          this.api.group(branchId, id).subscribe((g) => this.show(g));
        } else {
          this.error.set(inlineApiErrorKey(e));
        }
      },
    });
  }

  private show(g: GroupDetails): void {
    this.version = g.version;
    this.warnings.set(g.warnings ?? []);
    this.form.reset({
      academicYearId: g.academicYearId,
      code: g.code,
      nameAr: g.nameAr,
      nameEn: g.nameEn,
      groupTypeId: g.groupTypeId,
      programId: g.programId,
      stageId: g.stageId,
      gradeId: g.gradeId,
      domainIds: g.domainIds ?? [],
      ageMinMonths: g.ageMinMonths,
      ageMaxMonths: g.ageMaxMonths,
      capacity: g.capacity,
      defaultFacilityId: g.defaultFacilityId,
      descriptionAr: g.descriptionAr ?? '',
      descriptionEn: g.descriptionEn ?? '',
    });
  }
}

/** A group: details, status lifecycle (Planned → Active → Closed) and history. */
@Component({
  selector: 'app-group-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    Tag,
    LocalNamePipe,
    AuditTable,
    MatButton,
    MatIcon,
  ],
  template: `
    @if (group(); as g) {
      <app-page-header [title]="g | localName" [subtitle]="g.code">
        <div actions class="actions">
          @if (canManage()) {
            @if (g.status !== 'Closed') {
              <a matButton="filled" routerLink="edit"
                ><mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}</a
              >
            }
            @if (g.status === 'Planned') {
              <button matButton="outlined" type="button" (click)="setStatus(g, 'Active')">
                {{ 'education.groups.activate' | transloco }}
              </button>
            }
            @if (g.status === 'Active') {
              <button matButton="outlined" type="button" (click)="setStatus(g, 'Closed')">
                {{ 'education.groups.close' | transloco }}
              </button>
            }
          }
        </div>
      </app-page-header>
      @for (w of g.warnings; track w) {
        <div class="alert alert-warning" role="status">
          {{ warningKey(w) | transloco }}
        </div>
      }
      <dl class="card fields">
        <dt>{{ 'definitions.fields.status' | transloco }}</dt>
        <dd>
          <app-tag [tone]="tone[g.status]">{{
            'education.groups.status.' + g.status | transloco
          }}</app-tag>
        </dd>
        <dt>{{ 'education.fields.academicYear' | transloco }}</dt>
        <dd>{{ yearName(g.academicYearId) }}</dd>
        <dt>{{ 'education.fields.groupType' | transloco }}</dt>
        <dd>{{ name(types(), g.groupTypeId) }}</dd>
        <dt>{{ 'education.fields.program' | transloco }}</dt>
        <dd>{{ name(programs(), g.programId) }}</dd>
        <dt>{{ 'education.fields.stage' | transloco }}</dt>
        <dd>{{ name(stages(), g.stageId) }}</dd>
        <dt>{{ 'education.fields.grade' | transloco }}</dt>
        <dd>{{ name(grades(), g.gradeId) }}</dd>
        <dt>{{ 'education.fields.domains' | transloco }}</dt>
        <dd>
          @for (d of g.domainIds; track d) {
            <app-tag tone="primary">{{ name(domains(), d) }}</app-tag>
          } @empty {
            —
          }
        </dd>
        <dt>{{ 'education.fields.ageRange' | transloco }}</dt>
        <dd>
          @if (g.ageMinMonths !== null || g.ageMaxMonths !== null) {
            {{
              'education.groups.ageRange'
                | transloco: { min: g.ageMinMonths ?? '…', max: g.ageMaxMonths ?? '…' }
            }}
          } @else {
            —
          }
        </dd>
        <dt>{{ 'education.fields.capacity' | transloco }}</dt>
        <dd>{{ g.capacity }}</dd>
        <dt>{{ 'education.fields.defaultFacility' | transloco }}</dt>
        <dd>
          @if (g.defaultFacilityId) {
            <a [routerLink]="['/education/facilities', g.defaultFacilityId]">{{
              'education.groups.openFacility' | transloco
            }}</a>
          } @else {
            —
          }
        </dd>
        @if (g.descriptionAr || g.descriptionEn) {
          <dt>{{ 'definitions.fields.description' | transloco }}</dt>
          <dd>{{ lang() === 'ar' ? g.descriptionAr : g.descriptionEn }}</dd>
        }
      </dl>
      @if (canViewHistory()) {
        <section class="card">
          <h2 class="card-title">{{ 'audit.history' | transloco }}</h2>
          <app-audit-table [load]="history" />
        </section>
      }
    }
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(9rem, 13rem) 1fr;
      gap: 8px 16px;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }
  `,
})
export class GroupDetailsPage {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly id = input.required<string>();
  private readonly reload = signal(0);
  protected readonly tone = GROUP_TONE;
  protected readonly warningKey = apiErrorKey;
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly canManage = computed(() => this.auth.hasPermission(P.groupsManage));
  protected readonly canViewHistory = computed(() => this.auth.permissions().has('audit.view'));

  protected readonly years = toSignal(
    this.api.years(true).pipe(catchError(() => of([] as AcademicYearItem[]))),
    {
      initialValue: [] as AcademicYearItem[],
    },
  );
  protected readonly types = toSignal(definitionNames(this.apis, 'education.group_type'), {
    initialValue: new Map(),
  });
  protected readonly programs = toSignal(definitionNames(this.apis, 'education.program'), {
    initialValue: new Map(),
  });
  protected readonly stages = toSignal(definitionNames(this.apis, 'education.stage'), {
    initialValue: new Map(),
  });
  protected readonly grades = toSignal(definitionNames(this.apis, 'education.grade'), {
    initialValue: new Map(),
  });
  protected readonly domains = toSignal(definitionNames(this.apis, 'catalog.domain'), {
    initialValue: new Map(),
  });

  protected readonly group = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.context.activeBranchId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, branchId]) =>
        branchId ? this.api.group(branchId, id).pipe(catchError(() => of(null))) : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history('Group', this.id(), page, pageSize);

  protected name(names: Map<string, DefinitionSummary>, id: string | null): string {
    return id ? localName(names.get(id), this.lang()) : '—';
  }

  protected yearName(id: string): string {
    return localName(
      this.years().find((y) => y.id === id),
      this.lang(),
    );
  }

  protected async setStatus(g: GroupDetails, status: GroupStatus): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: status === 'Active' ? 'education.groups.activate' : 'education.groups.close',
      messageKey:
        status === 'Active' ? 'education.groups.activateMessage' : 'education.groups.closeMessage',
      params: { name: g.nameEn },
      danger: status === 'Closed',
    });
    if (!ok) return;
    this.api.setGroupStatus(this.context.activeBranchId()!, g.id, status).subscribe({
      next: () => {
        this.notifications.success('education.groups.saved');
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key, e.args);
      },
    });
  }
}
