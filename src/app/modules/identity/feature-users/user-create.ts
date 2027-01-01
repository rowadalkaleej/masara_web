import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError } from '@core';
import {
  FormField,
  ListSelect,
  PageHeader,
  PersonProfileFields,
  applyApiErrors,
  focusAfterRemoval,
  personProfileForm,
  personProfileValue,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { CreatedUser } from '../data-access/models';
import { AssignmentOptions, SUPERVISOR_ROLE_KEY } from '../ui/assignment-options';
import { inlineErrorKey } from '../ui/errors';

type AssignmentRow = FormGroup<{
  roleId: FormControl<string>;
  branchId: FormControl<string | null>;
}>;

/**
 * Create a user (BR-IAM-001) with optional first roles. By default an invitation email carries a link to set
 * the password; otherwise a temporary password is shown here once and must be changed at first sign-in (D3).
 */
@Component({
  selector: 'app-user-create',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssignmentOptions],
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    PersonProfileFields,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatSlideToggle,
    MatButton,
    MatIconButton,
    MatIcon,
    ListSelect,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'identity.users.createTitle' | transloco"
      [above]="[{ labelKey: 'nav.users', link: '/identity/users' }]"
    />

    @if (created(); as c) {
      <div class="card">
        @if (c.temporaryPassword) {
          <div class="alert alert-warning" role="status">
            {{ 'identity.users.temporaryShownOnce' | transloco }}
          </div>
          <p>{{ 'identity.users.temporaryPassword' | transloco }}</p>
          <div class="secret">
            <code dir="ltr">{{ c.temporaryPassword }}</code>
            <button matButton="outlined" type="button" (click)="copy(c.temporaryPassword)">
              <mat-icon svgIcon="content_copy" />
              {{ (copied() ? 'identity.common.copied' : 'identity.common.copy') | transloco }}
            </button>
          </div>
        } @else {
          <div class="alert alert-success" role="status">
            {{ 'identity.users.invitationSent' | transloco: { email: c.user.email } }}
          </div>
        }
        <div class="form-actions">
          <a matButton routerLink="..">{{ 'identity.users.backToList' | transloco }}</a>
          <a matButton="filled" [routerLink]="['..', c.user.id]">{{
            'identity.users.openUser' | transloco
          }}</a>
        </div>
      </div>
    } @else {
      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (formError(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <h2 class="card-title">{{ 'identity.users.profile' | transloco }}</h2>
        <div class="form-grid">
          <app-form-field
            [label]="'identity.users.fullName' | transloco"
            for="fullName"
            [required]="true"
            [control]="form.controls.fullName"
          >
            <mat-form-field
              ><input matInput id="fullName" formControlName="fullName" autocomplete="off"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'identity.users.email' | transloco"
            for="email"
            [required]="true"
            [control]="form.controls.email"
          >
            <mat-form-field
              ><input
                matInput
                id="email"
                type="email"
                formControlName="email"
                dir="ltr"
                autocomplete="off"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'identity.users.phone' | transloco"
            for="phoneNumber"
            [control]="form.controls.phoneNumber"
          >
            <mat-form-field
              ><input matInput id="phoneNumber" formControlName="phoneNumber" dir="ltr"
            /></mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'identity.users.language' | transloco"
            for="preferredLanguage"
            [control]="form.controls.preferredLanguage"
          >
            <mat-form-field>
              <mat-select
                id="preferredLanguage"
                aria-labelledby="preferredLanguage-label"
                formControlName="preferredLanguage"
              >
                <mat-option value="ar">العربية</mat-option>
                <mat-option value="en">English</mat-option>
              </mat-select>
            </mat-form-field>
          </app-form-field>
        </div>

        <h2 class="card-title section">{{ 'profile.title' | transloco }}</h2>
        <app-person-profile-fields [group]="form.controls.profile" />

        <h2 class="card-title section">{{ 'identity.users.initialRoles' | transloco }}</h2>
        <p class="muted">{{ 'identity.users.initialRolesHint' | transloco }}</p>
        <div formArrayName="assignments" class="rows">
          @for (row of assignments.controls; track row; let i = $index) {
            <div class="row" [formGroupName]="i">
              <app-list-select
                formControlName="roleId"
                [list]="options.roles"
                [textOf]="options.roleText"
                [label]="'identity.users.role' | transloco"
              />
              @if (options.role(row.controls.roleId.value)?.level === 'branch') {
                <app-list-select
                  formControlName="branchId"
                  [list]="options.branches"
                  [label]="'identity.users.branch' | transloco"
                />
              }
              <button
                matIconButton
                type="button"
                data-removes
                (click)="assignments.removeAt(i)"
                [attr.aria-label]="('identity.users.removeRole' | transloco) + ' ' + (i + 1)"
              >
                <mat-icon svgIcon="delete" />
              </button>
              @if (options.role(row.controls.roleId.value)?.systemKey === supervisor) {
                <p class="waits" role="status">
                  {{ 'identity.users.supervisorWaits' | transloco }}
                </p>
              }
            </div>
          }
        </div>
        <button matButton type="button" data-after-removal="add" (click)="addRow()">
          <mat-icon svgIcon="add" />
          {{ 'identity.users.addRole' | transloco }}
        </button>

        <div class="invite">
          <mat-slide-toggle formControlName="sendInvitation">{{
            'identity.users.sendInvitation' | transloco
          }}</mat-slide-toggle>
          <p class="muted">
            {{
              (form.controls.sendInvitation.value
                ? 'identity.users.sendInvitationHint'
                : 'identity.users.temporaryHint'
              ) | transloco
            }}
          </p>
        </div>

        <div class="form-actions">
          <a matButton routerLink="..">{{ 'common.cancel' | transloco }}</a>
          <button matButton="filled" type="submit" data-removes="form" [appWaits]="saving()">
            {{ 'identity.users.create' | transloco }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    .section {
      margin-block-start: 24px;
    }
    .rows {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-block: 8px;
    }
    .row {
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
    }
    .row app-list-select {
      inline-size: 16rem;
    }
    .waits {
      flex-basis: 100%;
      margin: 0;
    }
    .invite {
      margin-block-start: 16px;
    }
    .secret {
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
    }
    code {
      font-size: 16px;
      padding: 6px 10px;
      border-radius: var(--radius-sm);
      background: var(--color-surface-muted);
      border: 1px solid var(--color-border);
    }
  `,
})
export class UserCreate implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly options = inject(AssignmentOptions);
  protected readonly supervisor = SUPERVISOR_ROLE_KEY;

  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly created = signal<CreatedUser | null>(null);
  protected readonly copied = signal(false);

  protected readonly assignments = new FormArray<AssignmentRow>([]);
  protected readonly form = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    phoneNumber: ['', Validators.maxLength(32)],
    preferredLanguage: ['ar'],
    sendInvitation: [true],
    profile: personProfileForm(),
    assignments: this.assignments,
  });

  constructor() {
    const rows = toSignal(this.assignments.valueChanges);
    focusAfterRemoval(() => [rows(), this.created()]);
  }

  ngOnInit(): void {
    this.options.load();
  }

  protected addRow(): void {
    this.assignments.push(
      this.fb.group({
        roleId: this.fb.control('', Validators.required),
        branchId: new FormControl<string | null>(this.options.defaultBranchId()),
      }),
    );
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set(null);
    this.api
      .createUser({
        fullName: value.fullName.trim(),
        email: value.email.trim(),
        phoneNumber: value.phoneNumber.trim() || null,
        preferredLanguage: value.preferredLanguage,
        sendInvitation: value.sendInvitation,
        profile: personProfileValue(this.form.controls.profile),
        assignments: value.assignments.map((a) => ({
          roleId: a.roleId,
          branchId: this.options.role(a.roleId)?.level === 'branch' ? a.branchId : null,
        })),
      })
      .subscribe({
        next: (created) => this.created.set(created),
        error: (error: ApiError) => {
          this.saving.set(false);
          if (error.code === 'validation.failed') {
            applyApiErrors(this.form, error);
          } else {
            this.formError.set(inlineErrorKey(error));
          }
        },
      });
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}
