import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
  effect,
  untracked,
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
  EditedRecord,
  EmptyState,
  FormField,
  ListSelect,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Skeleton,
  Tag,
  TagTone,
  apiErrorKey,
  applyDefinitionErrors,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { catchError, combineLatest, firstValueFrom, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import {
  AcademicYearItem,
  GroupDetails,
  GroupInput,
  GroupItem,
  GroupStatus,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { injectNameOf, partsOf, readDefinitionNames, readIfAllowed } from '../ui/branch-scope';
import { educationReferences } from '../ui/history-references';
import { EDUCATION_ABOVE } from '../ui/pages-above';

export const GROUP_TONE: Record<GroupStatus, TagTone> = {
  Planned: 'information',
  Active: 'success',
  Closed: 'neutral',
};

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
    TextLangDirective,
    WaitsDirective,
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
          [aria-label]="'education.groups.targetYear' | transloco"
        >
          @for (y of targets; track y.id) {
            <mat-option [value]="y.id"
              ><bdi>{{ y | localName }}</bdi></mat-option
            >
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
              <span dir="ltr" class="mono">{{ g.code }}</span> · <bdi>{{ g | localName }}</bdi>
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
        [appWaits]="false"
        [notNow]="toChoose()"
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

  protected readonly toChoose = computed(() => {
    if (!this.target()) return 'education.groups.chooseTargetYear';
    return !this.selected().size && 'common.nothingChosen';
  });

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
    WaitsDirective,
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
    ListSelect,
    LoadFailed,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.groups.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    >
      <div actions class="actions">
        @if (canManage() && branch()) {
          @if (!years.failed()) {
            <button
              matButton="outlined"
              type="button"
              [appWaits]="!years.value() || (!list.value() && !list.failed())"
              [notNow]="noneToCopy()"
              (click)="copy()"
            >
              <mat-icon svgIcon="content_copy" /> {{ 'education.groups.copy' | transloco }}
            </button>
          }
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
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'education.fields.academicYear' | transloco
        }}</span>
        <app-list-select
          [ngModel]="year()"
          (ngModelChange)="year.set($event)"
          [list]="years"
          [label]="'education.fields.academicYear' | transloco"
          [allText]="'education.groups.allYears' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'definitions.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="status.set($event)"
            [aria-label]="'definitions.fields.status' | transloco"
          >
            <mat-option [value]="null">{{ 'definitions.list.allStatuses' | transloco }}</mat-option>
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ 'education.groups.status.' + s | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (names.failed() && list.value()?.items?.length) {
      <app-load-failed textKey="education.namesFailed" (retry)="names.reload()" />
    }
    <app-data-table
      [name]="'education.groups.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <a [routerLink]="row.id" dir="ltr" class="mono">{{ row.code }}</a>
          }
          @case ('name') {
            <bdi>{{ row | localName }}</bdi>
          }
          @case ('program') {
            <bdi>{{ nameOf(programs, row.programId) }}</bdi>
          }
          @case ('grade') {
            <bdi>{{ row.gradeId ? nameOf(grades, row.gradeId) : nameOf(stages, row.stageId) }}</bdi>
          }
          @case ('year') {
            <bdi>{{ nameOf(yearNames, row.academicYearId) }}</bdi>
          }
          @case ('status') {
            <app-tag [tone]="$any(tone)[row.status]">{{
              'education.groups.status.' + row.status | transloco
            }}</app-tag>
          }
          @default {
            <bdi>{{ row[column.field] }}</bdi>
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
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly tone = GROUP_TONE;
  protected readonly statuses: GroupStatus[] = ['Planned', 'Active', 'Closed'];
  protected readonly branch = this.context.activeBranch;
  protected readonly search = signal('');
  protected readonly year = signal<string | null>(null);
  protected readonly status = signal<GroupStatus | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly canManage = computed(() => this.auth.hasPermission(P.groupsManage));
  private readonly translations = translationChanges();
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  private readonly allYears = Loaded.now(() => this.api.years(true));
  /** To filter by and to copy to. The list has the groups of the archived ones too, so their names are read as well. */
  protected readonly years = this.allYears.map((years) =>
    years.filter((y) => y.status !== 'Archived'),
  );
  protected readonly nameOf = injectNameOf();
  protected readonly yearNames = this.allYears.map((years) => new Map(years.map((y) => [y.id, y])));
  protected readonly programs = Loaded.now(() =>
    readDefinitionNames(this.apis, 'education.program'),
  );
  protected readonly stages = Loaded.now(() => readDefinitionNames(this.apis, 'education.stage'));
  protected readonly grades = Loaded.now(() => readDefinitionNames(this.apis, 'education.grade'));
  /** The years only for who may read them: nobody else can try that again. */
  protected readonly names = partsOf(
    ...(this.auth.hasPermission(P.calendarView) ? [this.allYears] : []),
    ...[this.programs, this.stages, this.grades],
  );

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '8rem' },
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'year', header: t('education.fields.academicYear') },
      { field: 'program', header: t('education.fields.program') },
      { field: 'grade', header: t('education.fields.gradeOrStage') },
      { field: 'capacity', header: t('education.fields.capacity'), width: '7rem', numeric: true },
      { field: 'status', header: t('definitions.fields.status'), width: '9rem' },
    ];
  });

  protected readonly list = Loaded.paged(() => {
    const branchId = this.context.activeBranchId();
    return branchId
      ? this.api.groups({
          branchId,
          academicYearId: this.year(),
          status: this.status(),
          search: this.search().trim(),
          ...this.paging(),
        })
      : null;
  });

  protected readonly noneToCopy = computed(() => {
    if (this.list.failed()) return 'common.loadFailed';
    return !this.list.value()?.items.length && 'education.groups.noneToCopy';
  });

  protected async copy(): Promise<void> {
    const branchId = this.context.activeBranchId();
    if (!branchId) return;
    const ref = this.dialog.open<CopyGroupsDialog, CopyDialogData, CopyDialogResult>(
      CopyGroupsDialog,
      {
        data: {
          years: this.years.value() ?? [],
          sourceYearId: this.year(),
          groups: this.list.value()?.items ?? [],
        },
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
        this.list.reload();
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
    MatFormField,
    MatInput,
    MatButton,
    ListSelect,
    WaitsDirective,
    LoadFailed,
    Skeleton,
    EmptyState,
  ],
  template: `
    <app-page-header
      [title]="(id() ? 'education.groups.edit' : 'education.groups.new') | transloco"
      [above]="above"
    />
    @if (id() && !branchId()) {
      <app-empty-state [title]="'education.noBranch' | transloco" />
    } @else {
      @switch (record.state()) {
        @case ('loading') {
          <app-skeleton kind="form" />
        }
        @case ('failed') {
          <app-load-failed data-removes (retry)="record.load()" />
        }
        @default {
          <form class="card" data-removes [formGroup]="form" (ngSubmit)="save()" novalidate>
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
                <app-list-select
                  inputId="academicYearId"
                  formControlName="academicYearId"
                  [list]="years"
                  emptyKey="education.years.empty"
                />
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
                    lang="ar"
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
                    lang="en"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
            </div>
            <div class="form-actions">
              <a
                matButton
                [routerLink]="id() ? ['/education/groups', id()] : '/education/groups'"
                >{{ 'common.cancel' | transloco }}</a
              >
              <button matButton="filled" type="submit" [appWaits]="saving()">
                {{ 'common.save' | transloco }}
              </button>
            </div>
          </form>
        }
      }
    }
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
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.groups.title', link: '/education/groups' },
  ];
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly warnings = signal<string[]>([]);
  protected readonly warningKey = apiErrorKey;
  private version = 0;
  protected readonly branchId = this.context.activeBranchId;
  protected readonly record = new EditedRecord(
    () => this.api.group(this.branchId()!, this.id()!),
    (g) => this.show(g),
  );

  protected readonly years = Loaded.now(() =>
    this.api.years().pipe(map((ys) => ys.filter((y) => y.status !== 'Archived'))),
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
    programId: new FormControl<string | null>(null),
    stageId: new FormControl<string | null>(null),
    gradeId: new FormControl<string | null>(null),
    domainIds: new FormControl<string[]>([], { nonNullable: true }),
    ageMinMonths: new FormControl<number | null>(null, Validators.min(0)),
    ageMaxMonths: new FormControl<number | null>(null, Validators.min(0)),
    capacity: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    descriptionAr: new FormControl('', { nonNullable: true }),
    descriptionEn: new FormControl('', { nonNullable: true }),
  });

  protected readonly stageId = toSignal(this.form.controls.stageId.valueChanges, {
    initialValue: null,
  });

  constructor() {
    // Before the form is drawn, also when the branch is chosen only while the page is open.
    effect(() => {
      if (this.id() && this.branchId()) untracked(() => this.record.load());
    });
  }

  ngOnInit(): void {
    if (this.year()) this.form.controls.academicYearId.setValue(this.year()!);
    if (this.id()) {
      this.form.controls.code.disable();
      this.form.controls.academicYearId.disable();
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
      programId: v.programId,
      stageId: v.stageId,
      gradeId: v.gradeId,
      domainIds: v.domainIds,
      ageMinMonths: num(v.ageMinMonths),
      ageMaxMonths: num(v.ageMaxMonths),
      capacity: num(v.capacity),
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
          this.record.load();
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
      programId: g.programId,
      stageId: g.stageId,
      gradeId: g.gradeId,
      domainIds: g.domainIds ?? [],
      ageMinMonths: g.ageMinMonths,
      ageMaxMonths: g.ageMaxMonths,
      capacity: g.capacity,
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
    LoadFailed,
    Skeleton,
    EmptyState,
    MatButton,
    MatIcon,
    TextLangDirective,
  ],
  template: `
    @if (group(); as g) {
      <app-page-header [title]="g | localName" [subtitle]="g.code" [above]="above">
        <div actions class="actions">
          @if (canManage()) {
            @if (g.status !== 'Closed') {
              <a matButton="filled" routerLink="edit"
                ><mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}</a
              >
            }
            @if (g.status === 'Planned') {
              <button
                matButton="outlined"
                type="button"
                data-removes
                data-after-removal="add"
                (click)="setStatus(g, 'Active')"
              >
                {{ 'education.groups.activate' | transloco }}
              </button>
            }
            @if (g.status === 'Active') {
              <button
                matButton="outlined"
                type="button"
                data-removes
                data-after-removal="add"
                (click)="setStatus(g, 'Closed')"
              >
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
      @if (names.failed()) {
        <app-load-failed textKey="education.namesFailed" (retry)="names.reload()" />
      }
      <dl class="card fields">
        <dt>{{ 'definitions.fields.status' | transloco }}</dt>
        <dd>
          <app-tag [tone]="tone[g.status]">{{
            'education.groups.status.' + g.status | transloco
          }}</app-tag>
        </dd>
        <dt>{{ 'education.fields.academicYear' | transloco }}</dt>
        <dd>
          <bdi>{{ nameOf(years, g.academicYearId) }}</bdi>
        </dd>
        <dt>{{ 'education.fields.program' | transloco }}</dt>
        <dd>
          <bdi>{{ nameOf(programs, g.programId) }}</bdi>
        </dd>
        <dt>{{ 'education.fields.stage' | transloco }}</dt>
        <dd>
          <bdi>{{ nameOf(stages, g.stageId) }}</bdi>
        </dd>
        <dt>{{ 'education.fields.grade' | transloco }}</dt>
        <dd>
          <bdi>{{ nameOf(grades, g.gradeId) }}</bdi>
        </dd>
        <dt>{{ 'education.fields.domains' | transloco }}</dt>
        <dd>
          @for (d of g.domainIds; track d) {
            <app-tag tone="information"
              ><bdi>{{ nameOf(domains, d) }}</bdi></app-tag
            >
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
        @if (g.descriptionAr || g.descriptionEn) {
          <dt>{{ 'definitions.fields.description' | transloco }}</dt>
          <dd>
            <bdi>{{ lang() === 'ar' ? g.descriptionAr : g.descriptionEn }}</bdi>
          </dd>
        }
      </dl>
      @if (canViewHistory()) {
        <section class="card">
          <h2 class="card-title">{{ 'audit.history' | transloco }}</h2>
          <app-audit-table
            [load]="history"
            [references]="references"
            (refused)="historyRefused.set(true)"
          />
        </section>
      }
    } @else if (failed()) {
      <app-page-header [title]="'education.groups.title' | transloco" [above]="above" />
      <app-load-failed (retry)="tryAgain()" />
    } @else if (branchId()) {
      <app-skeleton kind="form" />
    } @else {
      <app-page-header [title]="'education.groups.title' | transloco" [above]="above" />
      <app-empty-state [title]="'education.noBranch' | transloco" />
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
      gap: 8px;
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
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.groups.title', link: '/education/groups' },
  ];
  private readonly reload = signal(0);
  protected readonly failed = signal(false);
  protected readonly branchId = this.context.activeBranchId;
  protected readonly tone = GROUP_TONE;
  protected readonly warningKey = apiErrorKey;
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly canManage = computed(() => this.auth.hasPermission(P.groupsManage));
  /** By the answer of the API, which looks at the branch of the group. */
  protected readonly historyRefused = signal(false);
  protected readonly canViewHistory = computed(
    () => this.auth.permissions().has('audit.view') && !this.historyRefused(),
  );

  protected readonly nameOf = injectNameOf();
  protected readonly years = readIfAllowed(P.calendarView, () =>
    this.api.years(true).pipe(map((years) => new Map(years.map((y) => [y.id, y])))),
  );
  protected readonly programs = Loaded.now(() =>
    readDefinitionNames(this.apis, 'education.program'),
  );
  protected readonly stages = Loaded.now(() => readDefinitionNames(this.apis, 'education.stage'));
  protected readonly grades = Loaded.now(() => readDefinitionNames(this.apis, 'education.grade'));
  protected readonly domains = readIfAllowed('catalog.view', () =>
    readDefinitionNames(this.apis, 'catalog.domain'),
  );
  protected readonly names = partsOf(
    ...[this.years, this.programs, this.stages, this.grades, this.domains],
  );

  protected readonly group = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.context.activeBranchId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, branchId]) => {
        this.failed.set(false);
        if (!branchId) return of(null);
        return this.api.group(branchId, id).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        );
      }),
    ),
    { initialValue: null },
  );

  protected readonly history = (page: number, pageSize: number) =>
    this.api.groupHistory(this.id(), page, pageSize);
  protected readonly references = educationReferences();

  constructor() {
    focusAfterRemoval(this.group);
  }

  protected tryAgain(): void {
    this.reload.update((n) => n + 1);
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
