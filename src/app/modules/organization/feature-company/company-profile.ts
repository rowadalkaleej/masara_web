import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, AuthService, CompanyBrandingService, NotificationService } from '@core';
import { ConfirmService, FormField, PageHeader, StatusBadge, applyApiErrors } from '@shared';
import { OrganizationApi } from '../data-access/organization.api';
import { CompanyDetails } from '../data-access/models';
import { P } from '../data-access/permissions';
import { inlineErrorKey } from '../ui/errors';
import { LogoUpload } from '../ui/logo-upload';

/**
 * Company Profile (BR-ORG-001): names, contact details and logo. Read-only without
 * `organization.company.update`; the status is changed by platform administrators only (decision D2). A save
 * updates the header and sign-in page at once.
 */
@Component({
  selector: 'app-company-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    StatusBadge,
    LogoUpload,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="'organization.company.title' | transloco"
      [subtitle]="'organization.company.subtitle' | transloco"
    />

    @if (company(); as c) {
      <div class="card summary">
        <app-logo-upload
          [src]="branding.logoUrl()"
          [editable]="canEdit"
          [busy]="logoBusy()"
          [error]="logoError()"
          (upload)="uploadLogo($event)"
          (remove)="removeLogo()"
        />
        <dl class="facts">
          <div>
            <dt>{{ 'organization.company.code' | transloco }}</dt>
            <dd dir="ltr">{{ c.code }}</dd>
          </div>
          <div>
            <dt>{{ 'organization.company.status' | transloco }}</dt>
            <dd>
              <app-status-badge [status]="c.isActive ? 'active' : 'inactive'" />
              @if (canChangeStatus) {
                <button matButton type="button" [disabled]="busy()" (click)="toggleStatus(c)">
                  {{
                    (c.isActive
                      ? 'organization.company.deactivate'
                      : 'organization.company.activate'
                    ) | transloco
                  }}
                </button>
              }
            </dd>
          </div>
        </dl>
      </div>

      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h2 class="card-title">{{ 'organization.company.details' | transloco }}</h2>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="form-grid">
          <app-form-field
            [label]="'organization.fields.nameAr' | transloco"
            for="nameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field
              ><input matInput id="nameAr" formControlName="nameAr" dir="rtl"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'organization.fields.nameEn' | transloco"
            for="nameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field
              ><input matInput id="nameEn" formControlName="nameEn" dir="ltr"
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
        @if (canEdit) {
          <div class="form-actions">
            <button matButton="filled" type="submit" [disabled]="busy() || form.pristine">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        }
      </form>
    }
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      align-items: center;
      justify-content: space-between;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin: 0;
    }
    .facts dt {
      color: var(--color-text-muted);
      font-size: 12px;
    }
    .facts dd {
      margin: 4px 0 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
    }
  `,
})
export class CompanyProfile implements OnInit {
  private readonly api = inject(OrganizationApi);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);
  protected readonly branding = inject(CompanyBrandingService);
  private readonly auth = inject(AuthService);

  protected readonly canEdit = this.auth.hasPermission(P.companyUpdate);
  protected readonly canChangeStatus = this.auth.hasPermission(P.companyManageStatus);

  protected readonly company = signal<CompanyDetails | null>(null);
  protected readonly busy = signal(false);
  protected readonly logoBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly logoError = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    nameAr: ['', [Validators.required, Validators.maxLength(200)]],
    nameEn: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.email, Validators.maxLength(256)]],
    phoneNumber: ['', Validators.maxLength(32)],
    address: ['', Validators.maxLength(500)],
  });

  ngOnInit(): void {
    if (!this.canEdit) {
      this.form.disable();
    }
    this.api.company().subscribe((c) => this.show(c));
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const current = this.company();
    if (this.form.invalid || !current) {
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api
      .updateCompany(
        {
          nameAr: v.nameAr.trim(),
          nameEn: v.nameEn.trim(),
          email: v.email.trim() || null,
          phoneNumber: v.phoneNumber.trim() || null,
          address: v.address.trim() || null,
        },
        current.version,
      )
      .subscribe({
        next: (c) => {
          this.busy.set(false);
          this.show(c);
          this.notifications.success('organization.company.saved');
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          if (error.code === 'validation.failed') {
            applyApiErrors(this.form, error);
          } else if (error.code === 'common.concurrency_conflict') {
            this.api.company().subscribe((c) => this.show(c));
          } else {
            this.error.set(inlineErrorKey(error));
          }
        },
      });
  }

  protected uploadLogo(file: File): void {
    this.logoBusy.set(true);
    this.logoError.set(null);
    this.api.setCompanyLogo(file).subscribe({
      next: (c) => {
        this.logoBusy.set(false);
        this.show(c);
      },
      error: (error: ApiError) => {
        this.logoBusy.set(false);
        this.logoError.set(inlineErrorKey(error));
      },
    });
  }

  protected removeLogo(): void {
    this.logoBusy.set(true);
    this.api.removeCompanyLogo().subscribe({
      next: (c) => {
        this.logoBusy.set(false);
        this.show(c);
      },
      error: () => this.logoBusy.set(false),
    });
  }

  protected async toggleStatus(c: CompanyDetails): Promise<void> {
    const deactivate = c.isActive;
    const ok = await this.confirm.ask({
      titleKey: deactivate ? 'organization.company.deactivate' : 'organization.company.activate',
      messageKey: deactivate
        ? 'organization.company.deactivateMessage'
        : 'organization.company.activateMessage',
      danger: deactivate,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.api.setCompanyStatus(!deactivate).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.show(updated);
      },
      error: () => this.busy.set(false),
    });
  }

  private show(c: CompanyDetails): void {
    this.company.set(c);
    this.branding.apply(c);
    this.form.reset({
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      email: c.email ?? '',
      phoneNumber: c.phoneNumber ?? '',
      address: c.address ?? '',
    });
    if (!this.canEdit) {
      this.form.disable();
    }
  }
}
