import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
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
import { ConfirmService, EmptyState, FormField, LocalNamePipe, PageHeader, Tag } from '@shared';
import { CategoryInput, CategoryItem } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DIALOG, DX_STYLES, DxStatusTag, diagnosisErrorKey } from '../ui/diagnosis-ui';

interface Row {
  item: CategoryItem;
  depth: number;
  first: boolean;
  last: boolean;
}

/** Orders categories as a tree: each parent followed by its children, by sequence. */
export function categoryTree(items: readonly CategoryItem[]): Row[] {
  const rows: Row[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const level = items
      .filter((c) => (c.parentId ?? null) === parentId)
      .sort((a, b) => a.sequence - b.sequence);
    level.forEach((item, i) => {
      rows.push({ item, depth, first: i === 0, last: i === level.length - 1 });
      walk(item.id, depth + 1);
    });
  };
  walk(null, 0);
  return rows;
}

/** The categories of diagnoses (DX2): a tree two levels deep, ordered, activated and reviewed. */
@Component({
  selector: 'app-dx-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LocalNamePipe,
    Tag,
    DxStatusTag,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.categories.title' | transloco"
      [subtitle]="'diagnosis.categories.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <button matButton="filled" type="button" (click)="edit(null)">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.categories.add' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (rows().length) {
      <div class="card dx-wrap">
        <table class="dx">
          <thead>
            <tr>
              <th scope="col">{{ 'diagnosis.fields.code' | transloco }}</th>
              <th scope="col">{{ 'diagnosis.fields.name' | transloco }}</th>
              <th scope="col" class="num">{{ 'diagnosis.categories.count' | transloco }}</th>
              <th scope="col" style="inline-size: 8rem">
                {{ 'diagnosis.fields.status' | transloco }}
              </th>
              <th scope="col" class="actions">
                <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.item.id) {
              <tr>
                <td dir="ltr" class="mono">{{ r.item.code }}</td>
                <td>
                  <span [style.padding-inline-start.px]="r.depth * 24">{{
                    r.item | localName
                  }}</span>
                  @if (!r.item.reviewedAt) {
                    <app-tag tone="gold">{{ 'diagnosis.common.notReviewed' | transloco }}</app-tag>
                  }
                </td>
                <td class="num">{{ r.item.diagnosisCount }}</td>
                <td>
                  <app-dx-status [status]="r.item.isActive ? 'Active' : 'Inactive'" />
                </td>
                <td class="actions">
                  @if (canManage()) {
                    <button
                      matIconButton
                      type="button"
                      [disabled]="r.first"
                      (click)="move(r, -1)"
                      [attr.aria-label]="'diagnosis.common.moveUp' | transloco"
                      [matTooltip]="'diagnosis.common.moveUp' | transloco"
                    >
                      <mat-icon svgIcon="arrow_upward" />
                    </button>
                    <button
                      matIconButton
                      type="button"
                      [disabled]="r.last"
                      (click)="move(r, 1)"
                      [attr.aria-label]="'diagnosis.common.moveDown' | transloco"
                      [matTooltip]="'diagnosis.common.moveDown' | transloco"
                    >
                      <mat-icon svgIcon="arrow_downward" />
                    </button>
                    <button
                      matIconButton
                      type="button"
                      (click)="edit(r.item)"
                      [attr.aria-label]="'diagnosis.common.edit' | transloco"
                      [matTooltip]="'diagnosis.common.edit' | transloco"
                    >
                      <mat-icon svgIcon="edit" />
                    </button>
                    <button matButton type="button" (click)="toggle(r.item)">
                      {{
                        (r.item.isActive
                          ? 'diagnosis.common.deactivate'
                          : 'diagnosis.common.activate'
                        ) | transloco
                      }}
                    </button>
                  }
                  @if (canReview() && !r.item.reviewedAt) {
                    <button matButton type="button" (click)="review(r.item)">
                      {{ 'diagnosis.common.markReviewed' | transloco }}
                    </button>
                  }
                  @if (canManage() && !r.item.diagnosisCount) {
                    <button
                      matIconButton
                      type="button"
                      (click)="remove(r.item)"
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
        </table>
      </div>
    } @else if (!loading()) {
      <app-empty-state [title]="'diagnosis.categories.empty' | transloco" />
    }
  `,
  styles: [DX_STYLES],
})
export class DiagnosisCategories {
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  protected readonly items = signal<CategoryItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly rows = computed(() => categoryTree(this.items()));
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));
  protected readonly canReview = computed(() => this.auth.hasPermission(DP.catalogReview));

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.categories(true).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private fail(e: ApiError): void {
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  }

  private done = {
    next: () => {
      this.notifications.success('diagnosis.saved');
      this.load();
    },
    error: (e: ApiError) => this.fail(e),
  };

  protected edit(item: CategoryItem | null): void {
    this.dialog
      .open(CategoryDialog, {
        ...DIALOG,
        data: { item, parents: this.items().filter((c) => !c.parentId && c.id !== item?.id) },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load();
      });
  }

  protected move(r: Row, delta: number): void {
    const siblings = this.rows()
      .filter((x) => (x.item.parentId ?? null) === (r.item.parentId ?? null))
      .map((x) => x.item.id);
    const i = siblings.indexOf(r.item.id);
    [siblings[i], siblings[i + delta]] = [siblings[i + delta], siblings[i]];
    this.api.orderCategories(r.item.parentId, siblings).subscribe(this.done);
  }

  protected toggle(c: CategoryItem): void {
    this.api.setCategoryStatus(c.id, !c.isActive).subscribe(this.done);
  }

  protected review(c: CategoryItem): void {
    this.api.reviewCategory(c.id).subscribe(this.done);
  }

  protected async remove(c: CategoryItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.categories.deleteTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (ok) this.api.deleteCategory(c.id).subscribe(this.done);
  }
}

interface CategoryDialogData {
  item: CategoryItem | null;
  parents: CategoryItem[];
}

/** Adds or edits a category. The code cannot change once saved. */
@Component({
  selector: 'app-dx-category-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.item ? 'diagnosis.categories.edit' : 'diagnosis.categories.add') | transloco }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'diagnosis.fields.code' | transloco"
            for="cat-code"
            [required]="true"
            [control]="form.controls.code"
          >
            <mat-form-field>
              <input matInput id="cat-code" formControlName="code" dir="ltr" maxlength="50" />
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'diagnosis.categories.parent' | transloco" for="cat-parent">
            <mat-form-field>
              <mat-select
                id="cat-parent"
                aria-labelledby="cat-parent-label"
                formControlName="parentId"
              >
                <mat-option [value]="null">{{
                  'diagnosis.categories.noParent' | transloco
                }}</mat-option>
                @for (p of data.parents; track p.id) {
                  <mat-option [value]="p.id">{{ p | localName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.fields.nameAr' | transloco"
            for="cat-nameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field>
              <input matInput id="cat-nameAr" formControlName="nameAr" dir="rtl" maxlength="200" />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'diagnosis.fields.nameEn' | transloco"
            for="cat-nameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field>
              <input matInput id="cat-nameEn" formControlName="nameEn" dir="ltr" maxlength="200" />
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'diagnosis.fields.descriptionAr' | transloco" for="cat-dAr">
            <mat-form-field>
              <textarea
                matInput
                id="cat-dAr"
                formControlName="descriptionAr"
                dir="rtl"
                rows="2"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field [label]="'diagnosis.fields.descriptionEn' | transloco" for="cat-dEn">
            <mat-form-field>
              <textarea
                matInput
                id="cat-dEn"
                formControlName="descriptionEn"
                dir="ltr"
                rows="2"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button matButton="filled" type="submit" [disabled]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class CategoryDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject(MatDialogRef<CategoryDialog, boolean>);
  protected readonly data = inject<CategoryDialogData>(MAT_DIALOG_DATA);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    code: new FormControl(this.data.item?.code ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    parentId: new FormControl<string | null>(this.data.item?.parentId ?? null),
    nameAr: new FormControl(this.data.item?.nameAr ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    nameEn: new FormControl(this.data.item?.nameEn ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    descriptionAr: new FormControl<string | null>(this.data.item?.descriptionAr ?? null),
    descriptionEn: new FormControl<string | null>(this.data.item?.descriptionEn ?? null),
  });

  constructor() {
    if (this.data.item) this.form.controls.code.disable();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const input = this.form.getRawValue() as CategoryInput;
    this.busy.set(true);
    this.error.set(null);
    const call = this.data.item
      ? this.api.updateCategory(this.data.item, input)
      : this.api.createCategory(input);
    call.subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
