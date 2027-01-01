import { ChangeDetectionStrategy, Component, inject, input, signal, OnInit } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import {
  EditedRecord,
  FormField,
  LoadFailed,
  PageHeader,
  Skeleton,
  WaitsDirective,
  applyApiErrors,
  TextLangDirective,
} from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { AccessLevel, RoleDetails } from '../data-access/models';
import { inlineErrorKey } from '../ui/errors';

/**
 * Create or rename a role. The level is chosen once, at creation; permissions are set on the role's page.
 * Editing sends the version it loaded (`If-Match`), so a concurrent change is reported, not overwritten.
 */
@Component({
  selector: 'app-role-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    WaitsDirective,
    LoadFailed,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="(roleId() ? 'identity.roles.editTitle' : 'identity.roles.createTitle') | transloco"
      [above]="[{ labelKey: 'nav.roles', link: '/identity/roles' }]"
    />
    @switch (record.state()) {
      @case ('loading') {
        <app-skeleton kind="form" />
      }
      @case ('failed') {
        <app-load-failed data-removes (retry)="record.load()" />
      }
      @default {
        <form class="card" data-removes [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (formError(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          @if (conflict()) {
            <div class="alert alert-danger" role="alert">
              {{ 'definitions.form.conflict' | transloco }}
              <button type="button" class="reload link-button" (click)="record.load()">
                {{ 'definitions.form.reload' | transloco }}
              </button>
            </div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'identity.roles.nameAr' | transloco"
              for="nameAr"
              [required]="true"
              [control]="form.controls.nameAr"
            >
              <mat-form-field
                ><input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'identity.roles.nameEn' | transloco"
              for="nameEn"
              [required]="true"
              [control]="form.controls.nameEn"
            >
              <mat-form-field
                ><input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'identity.roles.level' | transloco"
              for="level"
              [required]="true"
              [control]="form.controls.level"
              [hint]="
                (roleId() ? 'identity.roles.levelFixed' : 'identity.roles.levelHint') | transloco
              "
            >
              <mat-form-field>
                <mat-select id="level" aria-labelledby="level-label" formControlName="level">
                  @for (l of levels; track l) {
                    <mat-option [value]="l">{{ 'level.' + l | transloco }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'identity.roles.description' | transloco"
              for="description"
              [control]="form.controls.description"
            >
              <mat-form-field>
                <textarea
                  matInput
                  id="description"
                  formControlName="description"
                  rows="2"
                ></textarea>
              </mat-form-field>
            </app-form-field>
          </div>
          <div class="form-actions">
            <a matButton routerLink="..">{{ 'common.cancel' | transloco }}</a>
            <button matButton="filled" type="submit" [appWaits]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      }
    }
  `,
})
export class RoleForm implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  /** From the route (`:roleId`), absent when creating. */
  readonly roleId = input<string>();

  protected readonly levels: AccessLevel[] = ['branch', 'platform'];
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Somebody else saved the role since it was read. */
  protected readonly conflict = signal(false);
  private version = 0;
  protected readonly record = new EditedRecord(
    () => this.api.role(this.roleId()!),
    (role) => this.show(role),
  );

  protected readonly form = inject(NonNullableFormBuilder).group({
    nameAr: ['', [Validators.required, Validators.maxLength(100)]],
    nameEn: ['', [Validators.required, Validators.maxLength(100)]],
    level: ['branch' as AccessLevel, Validators.required],
    description: ['', Validators.maxLength(500)],
  });

  ngOnInit(): void {
    if (!this.roleId()) {
      return;
    }
    this.form.controls.level.disable();
    this.record.load();
  }

  private show(role: RoleDetails): void {
    this.version = role.version;
    this.conflict.set(false);
    this.form.patchValue({
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      level: role.level,
      description: role.description ?? '',
    });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const input = {
      nameAr: value.nameAr.trim(),
      nameEn: value.nameEn.trim(),
      description: value.description.trim() || null,
    };
    const id = this.roleId();
    this.saving.set(true);
    this.formError.set(null);
    this.conflict.set(false);
    const request = id
      ? this.api.updateRole(id, input, this.version)
      : this.api.createRole({ ...input, level: value.level, permissions: [] });
    request.subscribe({
      next: (role) => {
        this.notifications.success('identity.roles.saved');
        void this.router.navigate(['/identity/roles', role.id]);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        if (error.code === 'validation.failed') {
          applyApiErrors(this.form, error);
        } else if (error.code === 'common.concurrency_conflict') {
          this.conflict.set(true);
        } else {
          this.formError.set(inlineErrorKey(error));
        }
      },
    });
  }
}
