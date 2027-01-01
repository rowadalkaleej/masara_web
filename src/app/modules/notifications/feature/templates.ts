import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  PageHeader,
  Skeleton,
  UNSAVED,
  inlineApiErrorKey,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { Channel, NotificationsApi, TemplateItem } from '../data-access/notifications.api';

/**
 * The message templates per event and channel (notifications.md), in Arabic and English. Placeholders such as
 * {student} and {code} are filled when a message is sent. Until a provider is subscribed, SMS, WhatsApp and email
 * go to the API's console log (H1).
 */
@Component({
  selector: 'app-notification-templates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    LoadFailed,
    Skeleton,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'notifications.templates.title' | transloco"
      [subtitle]="'notifications.templates.subtitle' | transloco"
    />
    <p class="alert alert-warning" role="status">{{ 'notifications.draftNotice' | transloco }}</p>
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'notifications.channel' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="channel()"
            (ngModelChange)="show($event)"
            [aria-label]="'notifications.channel' | transloco"
          >
            @for (c of channels; track c) {
              <mat-option [value]="c">{{ 'notifications.channels.' + c | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (templates.failed()) {
      <app-load-failed (retry)="templates.reload()" />
    } @else if (!templates.value()) {
      <app-skeleton kind="list" />
    }
    <div class="layout has-gap">
      @if (shown().length) {
        <ul class="card keys">
          @for (t of shown(); track t.id) {
            <li>
              <button
                type="button"
                class="key"
                [attr.aria-current]="t.id === selected()?.id"
                [appWaits]="busy()"
                (click)="pick(t)"
              >
                {{ 'notifications.keys.' + keyName(t.key) | transloco }}
              </button>
            </li>
          }
        </ul>
      }
      @if (selected(); as t) {
        <form class="card" [formGroup]="form" (ngSubmit)="save(t)" novalidate>
          <h2 class="card-title">
            {{ 'notifications.keys.' + keyName(t.key) | transloco }} ·
            {{ 'notifications.channels.' + t.channel | transloco }}
          </h2>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'notifications.templates.titleAr' | transloco"
              for="tpl-titleAr"
              [control]="form.controls.titleAr"
            >
              <mat-form-field
                ><input matInput id="tpl-titleAr" formControlName="titleAr" dir="rtl" lang="ar"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'notifications.templates.titleEn' | transloco"
              for="tpl-titleEn"
              [control]="form.controls.titleEn"
            >
              <mat-form-field
                ><input matInput id="tpl-titleEn" formControlName="titleEn" dir="ltr" lang="en"
              /></mat-form-field>
            </app-form-field>
          </div>
          <app-form-field
            [label]="'notifications.templates.bodyAr' | transloco"
            for="tpl-bodyAr"
            [required]="true"
            [control]="form.controls.bodyAr"
          >
            <mat-form-field>
              <textarea
                matInput
                id="tpl-bodyAr"
                rows="3"
                formControlName="bodyAr"
                dir="rtl"
                lang="ar"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'notifications.templates.bodyEn' | transloco"
            for="tpl-bodyEn"
            [required]="true"
            [control]="form.controls.bodyEn"
          >
            <mat-form-field>
              <textarea
                matInput
                id="tpl-bodyEn"
                rows="3"
                formControlName="bodyEn"
                dir="ltr"
                lang="en"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <p class="muted">{{ 'notifications.templates.placeholders' | transloco }}</p>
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
      }
    </div>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(14rem, 20rem) 1fr;
      gap: 16px;
      align-items: start;
    }
    /* The list is long: the texts stay in view beside it. */
    form {
      position: sticky;
      inset-block-start: 16px;
    }
    @media (max-width: 800px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
      .keys {
        max-block-size: 40vh;
        overflow-y: auto;
      }
      form {
        position: static;
      }
    }
    .keys {
      list-style: none;
      margin: 0;
      display: grid;
      gap: 4px;
    }
    .key {
      inline-size: 100%;
      padding: 8px 12px;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      background: none;
      font: inherit;
      color: inherit;
      text-align: start;
      cursor: pointer;
    }
    .key[aria-current='true'] {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
  `,
})
export class TemplatesPage implements HasUnsavedChanges {
  private readonly api = inject(NotificationsApi);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);
  protected readonly channels: Channel[] = ['Sms', 'InApp', 'Email', 'WhatsApp'];
  protected readonly channel = signal<Channel>('Sms');
  protected readonly selected = signal<TemplateItem | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    titleAr: new FormControl('', { nonNullable: true, validators: Validators.maxLength(200) }),
    titleEn: new FormControl('', { nonNullable: true, validators: Validators.maxLength(200) }),
    bodyAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1000)],
    }),
    bodyEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1000)],
    }),
  });
  /** The last ones stay when they cannot be read again. */
  protected readonly templates = new Loaded(
    () => this.api.templates(),
    () => {
      if (!this.selected()) this.openFirst();
    },
    true,
  );
  protected readonly shown = computed(() =>
    (this.templates.value() ?? []).filter((t) => t.channel === this.channel()),
  );

  constructor() {
    this.templates.reload();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected keyName(key: string): string {
    return key.replace('.', '_');
  }

  /** Of another channel. What was typed and not saved stays open. */
  protected show(channel: Channel): void {
    this.channel.set(channel);
    if (this.form.pristine) this.openFirst();
  }

  private openFirst(): void {
    const [first] = this.shown();
    if (first) this.open(first);
    else this.selected.set(null);
  }

  /** What was typed in the open one and not saved is lost, so that is asked first. */
  protected async pick(t: TemplateItem): Promise<void> {
    if (t.id === this.selected()?.id) return;
    if (this.form.dirty && !(await this.confirm.ask(UNSAVED))) return;
    this.open(t);
  }

  private open(t: TemplateItem): void {
    this.selected.set(t);
    this.error.set(null);
    this.form.reset({
      titleAr: t.titleAr,
      titleEn: t.titleEn,
      bodyAr: t.bodyAr,
      bodyEn: t.bodyEn,
    });
  }

  protected save(t: TemplateItem): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    const sent = this.form.getRawValue();
    this.api.updateTemplate(t, sent).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success('notifications.templates.saved');
        // What was typed while it was saved stays, to be saved next.
        const now = this.form.getRawValue();
        if (JSON.stringify(now) === JSON.stringify(sent)) this.open(saved);
        else this.selected.set(saved);
        this.templates.reload();
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(inlineApiErrorKey(e));
      },
    });
  }
}
