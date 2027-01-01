import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  OnInit,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ApiError,
  AuthService,
  AuthUser,
  BranchContextService,
  LanguageCode,
  LanguageService,
  MyBranch,
  NotificationService,
} from '@core';
import {
  FormField,
  PageHeader,
  applyApiErrors,
  focusAfterRemoval,
  localPhone,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IdentityApi } from '../data-access/identity.api';
import { inlineErrorKey } from '../ui/errors';
import { LocalNamePipe } from '../ui/local-name';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * My profile: name, phone, preferred language (applied to the UI at once) and profile image; my branches and
 * roles, read-only. The email is changed by an administrator.
 */
@Component({
  selector: 'app-my-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    LocalNamePipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header [title]="'identity.me.title' | transloco" />

    <div class="card image-card">
      <div class="avatar">
        @if (imageUrl(); as url) {
          <img [src]="url" [alt]="'identity.me.image' | transloco" />
        } @else {
          <mat-icon svgIcon="person" />
        }
      </div>
      <div>
        <p class="muted">{{ 'identity.me.imageHint' | transloco }}</p>
        @if (imageError(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <input
          #file
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          (change)="upload(file)"
        />
        <button matButton="outlined" type="button" data-after-removal="add" (click)="file.click()">
          {{ 'identity.me.uploadImage' | transloco }}
        </button>
        @if (auth.user()?.hasProfileImage) {
          <button matButton type="button" data-removes (click)="removeImage()">
            {{ 'identity.me.removeImage' | transloco }}
          </button>
        }
      </div>
    </div>

    <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <div class="form-grid">
        <app-form-field
          [label]="'identity.users.fullName' | transloco"
          for="fullName"
          [required]="true"
          [control]="form.controls.fullName"
        >
          <mat-form-field
            ><input matInput id="fullName" formControlName="fullName"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'profile.fullNameEn' | transloco"
          for="fullNameEn"
          [control]="form.controls.fullNameEn"
        >
          <mat-form-field
            ><input matInput id="fullNameEn" formControlName="fullNameEn" dir="ltr" lang="en"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'identity.users.email' | transloco"
          for="email"
          [control]="form.controls.email"
          [hint]="'identity.me.emailHint' | transloco"
        >
          <mat-form-field
            ><input matInput id="email" formControlName="email" dir="ltr"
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
      <div class="form-actions">
        <button
          matButton="filled"
          type="submit"
          [notNow]="form.pristine && 'common.nothingToSave'"
          [appWaits]="busy()"
        >
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>

    <!-- A guardian without branches does not work at organization level: their children are in no active branch. -->
    @if (branches().length || !asGuardian()) {
      <div class="card">
        <h2 class="card-title">{{ 'identity.me.branches' | transloco }}</h2>
        @if (branches().length === 0) {
          <p class="muted">{{ 'identity.me.noBranches' | transloco }}</p>
        } @else {
          <ul class="branches">
            @for (b of branches(); track b.id) {
              <li>
                <strong
                  ><bdi>{{ b | localName }}</bdi></strong
                >
                <span class="muted">
                  @for (r of b.roles; track r.id; let last = $last) {
                    <bdi>{{ r | localName }}</bdi>{{ last ? '' : ' · ' }}
                  }
                </span>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  styles: `
    .image-card {
      display: flex;
      gap: 16px;
      align-items: center;
      flex-wrap: wrap;
    }
    .avatar {
      inline-size: 88px;
      block-size: 88px;
      border-radius: 50%;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .avatar img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
    }
    .avatar mat-icon {
      inline-size: 40px;
      block-size: 40px;
    }
    .branches {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 8px;
    }
    .branches li {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
  `,
})
export class MyProfile implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  protected readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly imageError = signal<string | null>(null);
  protected readonly imageUrl = signal<string | null>(null);
  private readonly context = inject(BranchContextService);
  private readonly allBranches = signal<MyBranch[]>([]);
  /** Someone with both portals sees the branches and roles of the active one. */
  protected readonly branches = computed(() =>
    this.auth.hasBothPortals() ? this.context.branches() : this.allBranches(),
  );
  /** An older API does not say the portal: the role decides then. */
  protected readonly asGuardian = computed(() => {
    const portal = this.auth.portal();
    return portal ? portal === 'guardian' : this.auth.isGuardian();
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    fullName: ['', [Validators.required, Validators.maxLength(200)]],
    fullNameEn: ['', Validators.maxLength(200)],
    email: [{ value: '', disabled: true }],
    phoneNumber: ['', Validators.maxLength(32)],
    preferredLanguage: ['ar'],
  });

  constructor() {
    focusAfterRemoval(this.auth.user);
    inject(DestroyRef).onDestroy(() => this.revokeImageUrl());
  }

  ngOnInit(): void {
    const user = this.auth.user();
    if (user) {
      this.apply(user);
      this.loadImage(user);
    }
    this.api
      .myBranches()
      .subscribe({ next: (b) => this.allBranches.set(b), error: () => this.allBranches.set([]) });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api
      .updateMe({
        fullName: v.fullName.trim(),
        fullNameEn: v.fullNameEn.trim() || null,
        phoneNumber: v.phoneNumber.trim() || null,
        preferredLanguage: v.preferredLanguage,
      })
      .subscribe({
        next: (user) => {
          this.busy.set(false);
          this.auth.updateUser(user);
          this.apply(user);
          if (user.preferredLanguage && user.preferredLanguage !== this.language.code()) {
            void this.language.use(user.preferredLanguage as LanguageCode);
          }
          this.notifications.success('identity.me.saved');
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          if (error.code === 'validation.failed') {
            applyApiErrors(this.form, error);
          } else {
            this.error.set(inlineErrorKey(error));
          }
        },
      });
  }

  protected upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.imageError.set(null);
    if (!IMAGE_TYPES.includes(file.type)) {
      this.imageError.set('identity.errors.identity.me.image_type');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.imageError.set('identity.errors.identity.me.image_too_large');
      return;
    }
    this.api.setMyImage(file).subscribe({
      next: (user) => {
        this.auth.updateUser(user);
        this.loadImage(user);
      },
      error: (error: ApiError) => this.imageError.set(inlineErrorKey(error)),
    });
  }

  protected removeImage(): void {
    this.api.removeMyImage().subscribe((user) => {
      this.auth.updateUser(user);
      this.revokeImageUrl();
      this.imageUrl.set(null);
    });
  }

  private loadImage(user: AuthUser): void {
    if (!user.hasProfileImage) {
      return;
    }
    // The image needs the bearer token, so it is fetched and shown from a blob URL.
    this.api.myImage().subscribe({
      next: (blob) => {
        this.revokeImageUrl();
        this.imageUrl.set(URL.createObjectURL(blob));
      },
      error: () => this.imageUrl.set(null),
    });
  }

  private apply(user: AuthUser): void {
    this.form.reset({
      fullName: user.fullName,
      fullNameEn: user.fullNameEn ?? '',
      email: user.email,
      phoneNumber: localPhone(user.phoneNumber),
      preferredLanguage: user.preferredLanguage ?? this.language.code(),
    });
  }

  private revokeImageUrl(): void {
    const url = this.imageUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
  }
}
