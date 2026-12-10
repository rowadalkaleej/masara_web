import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, PageHeader, Tag, inlineApiErrorKey } from '@shared';
import { catchError, of, switchMap } from 'rxjs';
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
    Tag,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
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
            (ngModelChange)="channel.set($event)"
            [aria-label]="'notifications.channel' | transloco"
          >
            @for (c of channels; track c) {
              <mat-option [value]="c">{{ 'notifications.channels.' + c | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    <div class="layout">
      <ul class="keys">
        @for (t of shown(); track t.id) {
          <li>
            <button
              type="button"
              class="key"
              [class.on]="t.id === selected()?.id"
              (click)="pick(t)"
            >
              <span>{{ 'notifications.keys.' + keyName(t.key) | transloco }}</span>
              @if (!t.isActive) {
                <app-tag tone="neutral">{{ 'notifications.templates.off' | transloco }}</app-tag>
              }
            </button>
          </li>
        }
      </ul>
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
                ><input matInput id="tpl-titleAr" formControlName="titleAr" dir="rtl"
              /></mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'notifications.templates.titleEn' | transloco"
              for="tpl-titleEn"
              [control]="form.controls.titleEn"
            >
              <mat-form-field
                ><input matInput id="tpl-titleEn" formControlName="titleEn" dir="ltr"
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
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <p class="muted">{{ 'notifications.templates.placeholders' | transloco }}</p>
          <mat-checkbox formControlName="isActive">{{
            'notifications.templates.active' | transloco
          }}</mat-checkbox>
          <div class="form-actions">
            <button matButton="filled" type="submit" [disabled]="busy() || form.pristine">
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
    @media (max-width: 800px) {
      .layout {
        grid-template-columns: 1fr;
      }
    }
    .keys {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 4px;
    }
    .key {
      inline-size: 100%;
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      background: none;
      font: inherit;
      color: inherit;
      text-align: start;
      cursor: pointer;
    }
    .key.on {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
  `,
})
export class TemplatesPage {
  private readonly api = inject(NotificationsApi);
  private readonly notifications = inject(NotificationService);
  protected readonly channels: Channel[] = ['Sms', 'InApp', 'Email', 'WhatsApp'];
  protected readonly channel = signal<Channel>('Sms');
  protected readonly selected = signal<TemplateItem | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly reload = signal(0);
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
    isActive: new FormControl(true, { nonNullable: true }),
  });
  private readonly templates = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() => this.api.templates().pipe(catchError(() => of([] as TemplateItem[])))),
    ),
    { initialValue: [] as TemplateItem[] },
  );
  protected readonly shown = computed(() =>
    this.templates().filter((t) => t.channel === this.channel()),
  );

  protected keyName(key: string): string {
    return key.replace('.', '_');
  }

  protected pick(t: TemplateItem): void {
    this.selected.set(t);
    this.error.set(null);
    this.form.reset({
      titleAr: t.titleAr,
      titleEn: t.titleEn,
      bodyAr: t.bodyAr,
      bodyEn: t.bodyEn,
      isActive: t.isActive,
    });
  }

  protected save(t: TemplateItem): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    this.api.updateTemplate(t, this.form.getRawValue()).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.notifications.success('notifications.templates.saved');
        this.pick(saved);
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(inlineApiErrorKey(e));
      },
    });
  }
}
