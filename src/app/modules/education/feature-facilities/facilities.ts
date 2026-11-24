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
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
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
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AuditTable,
  DataTable,
  DataTableColumn,
  DefinitionApis,
  EmptyState,
  FormField,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Tag,
  TagTone,
  applyDefinitionErrors,
  inlineApiErrorKey,
  translationChanges,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { TranslocoService } from '@jsverse/transloco';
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
  ACCESSIBILITY_FEATURES,
  FacilityDetails,
  FacilityItem,
  FacilityStatus,
  FacilityStatusInput,
  Page,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { definitionNames } from '../ui/branch-scope';

/** Building · floor · room, or a dash. */
export function facilityLocation(f: {
  building: string | null;
  floor: string | null;
  room: string | null;
}): string {
  return [f.building, f.floor, f.room].filter(Boolean).join(' · ') || '—';
}

export const FACILITY_TONE: Record<FacilityStatus, TagTone> = {
  Active: 'success',
  Unavailable: 'warning',
  Inactive: 'neutral',
};

const EMPTY: Page<FacilityItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/** Facilities of the active branch (BR-EDU-009): type, capacity, location and availability. */
@Component({
  selector: 'app-facilities-list',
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
      [title]="'education.facilities.title' | transloco"
      [subtitle]="
        branch() ? (branch()! | localName) : ('education.branchCalendar.noBranch' | transloco)
      "
    >
      <div actions>
        @if (canManage() && branch()) {
          <a matButton="filled" routerLink="new"
            ><mat-icon svgIcon="add" /> {{ 'education.facilities.new' | transloco }}</a
          >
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
          [ngModel]="status()"
          (ngModelChange)="status.set($event)"
          [attr.aria-label]="'definitions.fields.status' | transloco"
          [placeholder]="'definitions.fields.status' | transloco"
        >
          <mat-option [value]="null">{{ 'definitions.list.allStatuses' | transloco }}</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{
              'education.facilities.status.' + s | transloco
            }}</mat-option>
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
            {{ typeName(row.facilityTypeId) }}
          }
          @case ('location') {
            {{ location(row) }}
          }
          @case ('status') {
            <app-tag [tone]="$any(tone)[row.status]">{{
              'education.facilities.status.' + row.status | transloco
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
})
export class FacilitiesList {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);

  protected readonly tone = FACILITY_TONE;
  protected readonly location = facilityLocation;
  protected readonly statuses: FacilityStatus[] = ['Active', 'Unavailable', 'Inactive'];
  protected readonly branch = this.context.activeBranch;
  protected readonly search = signal('');
  protected readonly status = signal<FacilityStatus | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.facilitiesManage));
  private readonly translations = translationChanges();
  private readonly types = toSignal(definitionNames(this.apis, 'education.facility_type'), {
    initialValue: new Map(),
  });
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '8rem' },
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'type', header: t('education.fields.facilityType') },
      { field: 'capacity', header: t('education.fields.capacity'), width: '7rem' },
      { field: 'location', header: t('education.fields.location') },
      { field: 'status', header: t('definitions.fields.status'), width: '9rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.search),
      toObservable(this.status),
      toObservable(this.paging),
    ]).pipe(
      debounceTime(250),
      switchMap(([branchId, search, status, paging]) => {
        if (!branchId) return of(EMPTY);
        this.loading.set(true);
        return this.api.facilities({ branchId, search: search.trim(), status, ...paging }).pipe(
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

  protected typeName(id: string): string {
    const t = this.types().get(id);
    return t ? (this.lang() === 'ar' ? t.nameAr : t.nameEn) : '—';
  }
}

/** Create or edit a facility of the active branch. */
@Component({
  selector: 'app-facility-form',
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
    MatChipListbox,
    MatChipOption,
  ],
  template: `
    <app-page-header
      [title]="(id() ? 'education.facilities.edit' : 'education.facilities.new') | transloco"
    />
    <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <div class="form-grid">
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
          [label]="'education.fields.facilityType' | transloco"
          for="facilityTypeId"
          [required]="true"
          [control]="form.controls.facilityTypeId"
        >
          <app-definition-picker
            inputId="facilityTypeId"
            formControlName="facilityTypeId"
            type="education.facility_type"
            [label]="'education.fields.facilityType' | transloco"
          />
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
          [label]="'education.fields.building' | transloco"
          for="building"
          [control]="form.controls.building"
        >
          <mat-form-field
            ><input matInput id="building" formControlName="building"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.floor' | transloco"
          for="floor"
          [control]="form.controls.floor"
        >
          <mat-form-field><input matInput id="floor" formControlName="floor" /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.room' | transloco"
          for="room"
          [control]="form.controls.room"
        >
          <mat-form-field><input matInput id="room" formControlName="room" /></mat-form-field>
        </app-form-field>
      </div>
      <app-form-field
        [label]="'education.fields.accessibility' | transloco"
        for="features"
        [control]="form.controls.accessibilityFeatures"
      >
        <mat-chip-listbox
          id="features"
          [multiple]="true"
          formControlName="accessibilityFeatures"
          [attr.aria-label]="'education.fields.accessibility' | transloco"
        >
          @for (a of features; track a) {
            <mat-chip-option [value]="a">{{
              'education.facilities.features.' + a | transloco
            }}</mat-chip-option>
          }
        </mat-chip-listbox>
      </app-form-field>
      <div class="form-grid">
        <app-form-field
          [label]="'education.fields.equipmentAr' | transloco"
          for="equipmentAr"
          [control]="form.controls.equipmentAr"
        >
          <mat-form-field>
            <textarea
              matInput
              id="equipmentAr"
              rows="2"
              formControlName="equipmentAr"
              dir="rtl"
            ></textarea>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'education.fields.equipmentEn' | transloco"
          for="equipmentEn"
          [control]="form.controls.equipmentEn"
        >
          <mat-form-field>
            <textarea
              matInput
              id="equipmentEn"
              rows="2"
              formControlName="equipmentEn"
              dir="ltr"
            ></textarea>
          </mat-form-field>
        </app-form-field>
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
        <a
          matButton
          [routerLink]="id() ? ['/education/facilities', id()] : '/education/facilities'"
          >{{ 'common.cancel' | transloco }}</a
        >
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class FacilityForm implements OnInit {
  private readonly api = inject(EducationApi);
  private readonly context = inject(BranchContextService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  readonly id = input<string>();
  protected readonly features = ACCESSIBILITY_FEATURES;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private version = 0;

  protected readonly form = new FormGroup({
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
    facilityTypeId: new FormControl<string | null>(null, Validators.required),
    capacity: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    building: new FormControl('', { nonNullable: true }),
    floor: new FormControl('', { nonNullable: true }),
    room: new FormControl('', { nonNullable: true }),
    accessibilityFeatures: new FormControl<string[]>([], { nonNullable: true }),
    equipmentAr: new FormControl('', { nonNullable: true }),
    equipmentEn: new FormControl('', { nonNullable: true }),
    descriptionAr: new FormControl('', { nonNullable: true }),
    descriptionEn: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const id = this.id();
    const branchId = this.context.activeBranchId();
    if (id && branchId) {
      this.form.controls.code.disable();
      this.api.facility(branchId, id).subscribe((f) => this.show(f));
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
    const t = (s: string) => s.trim() || null;
    const input = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      facilityTypeId: v.facilityTypeId,
      capacity: Number(v.capacity),
      building: t(v.building),
      floor: t(v.floor),
      room: t(v.room),
      accessibilityFeatures: v.accessibilityFeatures,
      accessibilityNotesAr: null,
      accessibilityNotesEn: null,
      equipmentAr: t(v.equipmentAr),
      equipmentEn: t(v.equipmentEn),
      descriptionAr: t(v.descriptionAr),
      descriptionEn: t(v.descriptionEn),
    };
    const id = this.id();
    this.saving.set(true);
    this.error.set(null);
    (id
      ? this.api.updateFacility(branchId, id, input, this.version)
      : this.api.createFacility(branchId, { ...input, code: v.code })
    ).subscribe({
      next: (f) => {
        this.notifications.success('education.facilities.saved');
        void this.router.navigate(['/education/facilities', f.id]);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else if (e.code === 'common.concurrency_conflict' && id) {
          this.api.facility(branchId, id).subscribe((f) => this.show(f));
        } else {
          this.error.set(inlineApiErrorKey(e));
        }
      },
    });
  }

  private show(f: FacilityDetails): void {
    this.version = f.version;
    this.form.reset({
      code: f.code,
      nameAr: f.nameAr,
      nameEn: f.nameEn,
      facilityTypeId: f.facilityTypeId,
      capacity: f.capacity,
      building: f.building ?? '',
      floor: f.floor ?? '',
      room: f.room ?? '',
      accessibilityFeatures: f.accessibilityFeatures ?? [],
      equipmentAr: f.equipmentAr ?? '',
      equipmentEn: f.equipmentEn ?? '',
      descriptionAr: f.descriptionAr ?? '',
      descriptionEn: f.descriptionEn ?? '',
    });
  }
}

/** Mark a facility unavailable for a while (FR-EDU-092): from, until, reason. */
@Component({
  selector: 'app-facility-unavailable-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'education.facilities.markUnavailable' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <div class="form-grid">
          <app-form-field
            [label]="'education.fields.from' | transloco"
            for="uFrom"
            [control]="form.controls.unavailableFrom"
          >
            <mat-form-field
              ><input matInput id="uFrom" type="date" formControlName="unavailableFrom"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.until' | transloco"
            for="uUntil"
            [control]="form.controls.unavailableUntil"
          >
            <mat-form-field
              ><input matInput id="uUntil" type="date" formControlName="unavailableUntil"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.reasonAr' | transloco"
            for="uReasonAr"
            [control]="form.controls.reasonAr"
          >
            <mat-form-field
              ><input matInput id="uReasonAr" formControlName="reasonAr" dir="rtl"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'education.fields.reasonEn' | transloco"
            for="uReasonEn"
            [control]="form.controls.reasonEn"
          >
            <mat-form-field
              ><input matInput id="uReasonEn" formControlName="reasonEn" dir="ltr"
            /></mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button matButton="filled" type="submit">{{ 'common.save' | transloco }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class FacilityUnavailableDialog {
  private readonly ref = inject(MatDialogRef<FacilityUnavailableDialog, FacilityStatusInput>);
  protected readonly data = inject(MAT_DIALOG_DATA, { optional: true });
  protected readonly form = new FormGroup({
    unavailableFrom: new FormControl(new Date().toISOString().slice(0, 10), { nonNullable: true }),
    unavailableUntil: new FormControl('', { nonNullable: true }),
    reasonAr: new FormControl('', { nonNullable: true }),
    reasonEn: new FormControl('', { nonNullable: true }),
  });

  protected submit(): void {
    const v = this.form.getRawValue();
    this.ref.close({
      status: 'Unavailable',
      unavailableFrom: v.unavailableFrom || null,
      unavailableUntil: v.unavailableUntil || null,
      reasonAr: v.reasonAr.trim() || null,
      reasonEn: v.reasonEn.trim() || null,
    });
  }
}

/** A facility: details, availability actions and history. */
@Component({
  selector: 'app-facility-details',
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
    @if (facility(); as f) {
      <app-page-header [title]="f | localName" [subtitle]="f.code">
        <div actions class="actions">
          @if (canManage()) {
            <a matButton="filled" routerLink="edit"
              ><mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}</a
            >
            @if (f.status !== 'Unavailable') {
              <button matButton="outlined" type="button" (click)="unavailable()">
                {{ 'education.facilities.markUnavailable' | transloco }}
              </button>
            }
            @if (f.status !== 'Active') {
              <button matButton="outlined" type="button" (click)="setStatus('Active')">
                {{ 'definitions.actions.activate' | transloco }}
              </button>
            }
            @if (f.status !== 'Inactive') {
              <button matButton="outlined" type="button" (click)="setStatus('Inactive')">
                {{ 'definitions.actions.deactivate' | transloco }}
              </button>
            }
          }
        </div>
      </app-page-header>
      <dl class="card fields">
        <dt>{{ 'definitions.fields.status' | transloco }}</dt>
        <dd>
          <app-tag [tone]="tone[f.status]">{{
            'education.facilities.status.' + f.status | transloco
          }}</app-tag>
          @if (f.status === 'Unavailable') {
            <span dir="ltr"> {{ f.unavailableFrom ?? '' }} → {{ f.unavailableUntil ?? '…' }}</span>
            @if (f.unavailableReasonAr || f.unavailableReasonEn) {
              · {{ lang() === 'ar' ? f.unavailableReasonAr : f.unavailableReasonEn }}
            }
          }
        </dd>
        <dt>{{ 'education.fields.capacity' | transloco }}</dt>
        <dd>{{ f.capacity }}</dd>
        <dt>{{ 'education.fields.location' | transloco }}</dt>
        <dd>{{ location(f) }}</dd>
        <dt>{{ 'education.fields.accessibility' | transloco }}</dt>
        <dd>
          @for (a of f.accessibilityFeatures; track a) {
            <app-tag tone="primary">{{ 'education.facilities.features.' + a | transloco }}</app-tag>
          } @empty {
            —
          }
        </dd>
        <dt>{{ 'education.facilities.defaultFor' | transloco }}</dt>
        <dd>{{ f.groupsUsingAsDefault }}</dd>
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
export class FacilityDetailsPage {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly id = input.required<string>();
  private readonly reload = signal(0);
  protected readonly tone = FACILITY_TONE;
  protected readonly location = facilityLocation;
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly canManage = computed(() => this.auth.hasPermission(P.facilitiesManage));
  protected readonly canViewHistory = computed(() => this.auth.permissions().has('audit.view'));

  protected readonly facility = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.context.activeBranchId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, branchId]) =>
        branchId ? this.api.facility(branchId, id).pipe(catchError(() => of(null))) : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history('Facility', this.id(), page, pageSize);

  protected async unavailable(): Promise<void> {
    const ref = this.dialog.open<FacilityUnavailableDialog, unknown, FacilityStatusInput>(
      FacilityUnavailableDialog,
      {
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    const input = await firstValueFrom(ref.afterClosed());
    if (input) this.apply(input);
  }

  protected setStatus(status: FacilityStatus): void {
    this.apply({ status });
  }

  private apply(input: FacilityStatusInput): void {
    this.api.setFacilityStatus(this.context.activeBranchId()!, this.id(), input).subscribe({
      next: () => {
        this.notifications.success('education.facilities.saved');
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
