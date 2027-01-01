import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, NotificationService } from '@core';
import {
  EditedRecord,
  FormField,
  LoadFailed,
  PageHeader,
  Skeleton,
  WaitsDirective,
  applyApiErrors,
  localPhone,
} from '@shared';
import { BranchDetails } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { inlineErrorKey } from '../ui/errors';
import { LogoUpload } from '../ui/logo-upload';
import { ORGANIZATION_ABOVE } from '../ui/pages-above';

/** Branch codes (decision D5): 2–20 of A–Z, 0–9 and "-", upper-cased as typed. */
export const BRANCH_CODE_PATTERN = /^[A-Z0-9-]{2,20}$/;

/**
 * Create a branch, or edit one (BR-ORG-002). The code is chosen once and never changes. Editing sends the
 * version it loaded (`If-Match`); the logo is managed here too.
 */
@Component({
  selector: 'app-branch-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    LogoUpload,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
    LoadFailed,
    Skeleton,
  ],
  template: `
    <app-page-header
      [title]="
        (branchId() ? 'organization.branches.editTitle' : 'organization.branches.createTitle')
          | transloco
      "
      [above]="above"
    />

    @switch (record.state()) {
      @case ('loading') {
        <app-skeleton kind="form" />
      }
      @case ('failed') {
        <app-load-failed data-removes (retry)="record.load()" />
      }
      @default {
        @if (branchId()) {
          <div class="card">
            <app-logo-upload
              [src]="logoUrl()"
              [editable]="true"
              [busy]="logoBusy()"
              [error]="logoError()"
              (upload)="uploadLogo($event)"
              (remove)="removeLogo()"
            />
          </div>
        }

        <form class="card" data-removes [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (formError(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'organization.fields.code' | transloco"
              for="code"
              [required]="true"
              [control]="form.controls.code"
              [hint]="
                (branchId() ? 'organization.branches.codeFixed' : 'organization.branches.codeHint')
                  | transloco
              "
            >
              <mat-form-field>
                <input
                  matInput
                  id="code"
                  formControlName="code"
                  dir="ltr"
                  autocomplete="off"
                  (input)="upperCaseCode()"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.city' | transloco"
              for="city"
              [required]="true"
              [control]="form.controls.city"
            >
              <mat-form-field><input matInput id="city" formControlName="city" /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.nameAr' | transloco"
              for="nameAr"
              [required]="true"
              [control]="form.controls.nameAr"
            >
              <mat-form-field
                ><input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.nameEn' | transloco"
              for="nameEn"
              [required]="true"
              [control]="form.controls.nameEn"
            >
              <mat-form-field
                ><input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.email' | transloco"
              for="email"
              [control]="form.controls.email"
            >
              <mat-form-field
                ><input matInput id="email" type="email" formControlName="email" dir="ltr"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.phone' | transloco"
              for="phoneNumber"
              [control]="form.controls.phoneNumber"
            >
              <mat-form-field
                ><input matInput id="phoneNumber" formControlName="phoneNumber" dir="ltr"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'organization.fields.address' | transloco"
              for="address"
              [control]="form.controls.address"
            >
              <mat-form-field>
                <textarea matInput id="address" formControlName="address" rows="2"></textarea>
              </mat-form-field>
            </app-form-field>
          </div>
          <div class="form-actions">
            <a
              matButton
              [routerLink]="
                branchId() ? ['/organization/branches', branchId()] : '/organization/branches'
              "
              >{{ 'common.cancel' | transloco }}</a
            >
            <button matButton="filled" type="submit" [appWaits]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      }
    }
  `,
})
export class BranchForm implements OnInit {
  private readonly api = inject(OrganizationApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  /** From the route (`:branchId`), absent when creating. */
  readonly branchId = input<string>();

  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly logoUrl = signal<string | null>(null);
  protected readonly logoBusy = signal(false);
  protected readonly logoError = signal<string | null>(null);
  private version = 0;
  protected readonly record = new EditedRecord(
    () => this.api.branch(this.branchId()!),
    (b) => this.show(b),
  );

  protected readonly form = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required, Validators.pattern(BRANCH_CODE_PATTERN)]],
    nameAr: ['', [Validators.required, Validators.maxLength(200)]],
    nameEn: ['', [Validators.required, Validators.maxLength(200)]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.email, Validators.maxLength(256)]],
    phoneNumber: ['', Validators.maxLength(32)],
    address: ['', Validators.maxLength(500)],
  });
  protected readonly above = [
    ORGANIZATION_ABOVE,
    { labelKey: 'organization.branches.title', link: '/organization/branches' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.setLogoUrl(null));
  }

  ngOnInit(): void {
    if (!this.branchId()) {
      return;
    }
    this.form.controls.code.disable();
    this.record.load();
  }

  protected upperCaseCode(): void {
    const control = this.form.controls.code;
    const upper = control.value.toUpperCase();
    if (upper !== control.value) {
      control.setValue(upper, { emitEvent: false });
    }
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    const input = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      city: v.city.trim(),
      email: v.email.trim() || null,
      phoneNumber: v.phoneNumber.trim() || null,
      address: v.address.trim() || null,
    };
    const id = this.branchId();
    this.saving.set(true);
    this.formError.set(null);
    const request = id
      ? this.api.updateBranch(id, input, this.version)
      : this.api.createBranch({ ...input, code: v.code.trim() });
    request.subscribe({
      next: async (branch) => {
        this.notifications.success('organization.branches.saved');
        if (!id) {
          // A new branch appears in the switcher of an organization-wide administrator at once.
          await this.auth.loadAccess();
        }
        void this.router.navigate(['/organization/branches', branch.id]);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        if (error.code === 'validation.failed') {
          applyApiErrors(this.form, error);
        } else if (error.code === 'organization.branches.code_taken') {
          this.form.controls.code.setErrors({ api: { field: 'code', code: error.code } });
        } else if (error.code === 'common.concurrency_conflict' && id) {
          this.record.load();
        } else {
          this.formError.set(inlineErrorKey(error));
        }
      },
    });
  }

  protected uploadLogo(file: File): void {
    const id = this.branchId()!;
    this.logoBusy.set(true);
    this.logoError.set(null);
    this.api.setBranchLogo(id, file).subscribe({
      next: (b) => {
        this.logoBusy.set(false);
        this.version = b.version;
        this.loadLogo(b);
      },
      error: (error: ApiError) => {
        this.logoBusy.set(false);
        this.logoError.set(inlineErrorKey(error));
      },
    });
  }

  protected removeLogo(): void {
    const id = this.branchId()!;
    this.logoBusy.set(true);
    this.api.removeBranchLogo(id).subscribe({
      next: (b) => {
        this.logoBusy.set(false);
        this.version = b.version;
        this.setLogoUrl(null);
      },
      error: () => this.logoBusy.set(false),
    });
  }

  private show(b: BranchDetails): void {
    this.version = b.version;
    this.form.reset({
      code: b.code,
      nameAr: b.nameAr,
      nameEn: b.nameEn,
      city: b.city,
      email: b.email ?? '',
      phoneNumber: localPhone(b.phoneNumber),
      address: b.address ?? '',
    });
    this.loadLogo(b);
  }

  private loadLogo(b: BranchDetails): void {
    if (!b.logoVersion) {
      this.setLogoUrl(null);
      return;
    }
    this.api.branchLogo(b.id).subscribe({
      next: (blob) => this.setLogoUrl(URL.createObjectURL(blob)),
      error: () => this.setLogoUrl(null),
    });
  }

  private setLogoUrl(url: string | null): void {
    const previous = this.logoUrl();
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    this.logoUrl.set(url);
  }
}
