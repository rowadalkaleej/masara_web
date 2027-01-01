import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, LanguageService, NotificationService } from '@core';
import {
  AppDatePipe,
  ConfirmService,
  FormField,
  LoadFailed,
  PageHeader,
  Tag,
  applyApiErrors,
  focusAfterRemoval,
  localText,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
import { ConfigurationApi } from '../data-access/configuration.api';
import { GuardianPortal } from '../data-access/models';
import { CONFIGURATION_ABOVE } from '../ui/pages-above';

const NOTE_MAX_LENGTH = 500;
/** Somebody opened the portal while this page still showed it as closed. */
const GUARDIAN_PORTAL_NOT_CLOSED = 'configuration.guardian_portal.not_closed';

/** Closes the Guardian portal for every guardian, with a note for them, and opens it again. */
@Component({
  selector: 'app-guardian-portal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    LoadFailed,
    FormField,
    Tag,
    AppDatePipe,
    MatButton,
    MatFormField,
    MatInput,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'configuration.guardianPortal.title' | transloco"
      [subtitle]="'configuration.guardianPortal.subtitle' | transloco"
      [above]="above"
    />
    @if (failed()) {
      <app-load-failed (retry)="load()" />
    } @else if (portal(); as p) {
      <form class="card" [formGroup]="form" (ngSubmit)="submit(p)" novalidate>
        <p class="state">
          <span role="status">
            <app-tag [tone]="p.isClosed ? 'problem' : 'success'">{{
              (p.isClosed
                ? 'configuration.guardianPortal.closed'
                : 'configuration.guardianPortal.open'
              ) | transloco
            }}</app-tag>
          </span>
          @if (p.changedAt) {
            <span class="muted">
              {{ 'configuration.guardianPortal.changed' | transloco }}
              <span dir="ltr">{{ p.changedAt | appDate: 'datetime' }}</span>
              @if (nameOf(p); as name) {
                · <bdi>{{ name }}</bdi>
              }
            </span>
          }
        </p>
        <p>{{ 'configuration.guardianPortal.effect' | transloco }}</p>
        <p>{{ 'configuration.guardianPortal.noMessages' | transloco }}</p>
        <div class="alert alert-info" id="note-public">
          {{ 'configuration.guardianPortal.notePublic' | transloco }}
        </div>
        <div class="form-grid">
          <app-form-field
            [label]="'configuration.guardianPortal.noteAr' | transloco"
            [hint]="'configuration.guardianPortal.noteHint' | transloco"
            for="noteAr"
            [control]="form.controls.noteAr"
          >
            <mat-form-field>
              <textarea
                matInput
                id="noteAr"
                formControlName="noteAr"
                rows="3"
                dir="rtl"
                lang="ar"
                aria-describedby="note-public"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'configuration.guardianPortal.noteEn' | transloco"
            [hint]="'configuration.guardianPortal.noteHint' | transloco"
            for="noteEn"
            [control]="form.controls.noteEn"
          >
            <mat-form-field>
              <textarea
                matInput
                id="noteEn"
                formControlName="noteEn"
                rows="3"
                dir="ltr"
                lang="en"
                aria-describedby="note-public"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        </div>
        <div class="form-actions">
          @if (p.isClosed) {
            <button matButton="outlined" type="submit" [appWaits]="saving()">
              {{ 'configuration.guardianPortal.saveNote' | transloco }}
            </button>
            <button
              matButton="filled"
              type="button"
              data-removes
              data-after-removal="add"
              [appWaits]="saving()"
              (click)="open()"
            >
              {{ 'configuration.guardianPortal.openIt' | transloco }}
            </button>
          } @else {
            <button
              matButton="filled"
              type="submit"
              data-removes
              data-after-removal="add"
              [appWaits]="saving()"
            >
              {{ 'configuration.guardianPortal.closeIt' | transloco }}
            </button>
          }
        </div>
      </form>
    }
  `,
  styles: `
    .state {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-block-start: 0;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class GuardianPortalPage {
  private readonly api = inject(ConfigurationApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly language = inject(LanguageService);

  protected readonly portal = signal<GuardianPortal | null>(null);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    noteAr: ['', Validators.maxLength(NOTE_MAX_LENGTH)],
    noteEn: ['', Validators.maxLength(NOTE_MAX_LENGTH)],
  });
  protected readonly above = [CONFIGURATION_ABOVE];

  constructor() {
    focusAfterRemoval(this.portal);
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.guardianPortal().subscribe({
      next: (portal) => this.show(portal),
      error: () => this.failed.set(true),
    });
  }

  protected nameOf(portal: GuardianPortal): string {
    return localText(this.language.code(), {
      ar: portal.changedByName,
      en: portal.changedByNameEn,
    });
  }

  /** The button of the form: closes the portal, or saves the note alone while it is closed. */
  protected async submit(portal: GuardianPortal): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (portal.isClosed) {
      const { noteAr, noteEn } = this.form.getRawValue();
      this.save(
        this.api.saveGuardianPortalNote(noteAr, noteEn),
        'configuration.guardianPortal.noteSaved',
      );
      return;
    }
    const isAgreed = await this.confirm.ask({
      titleKey: 'configuration.guardianPortal.confirm.title',
      messageKey: 'configuration.guardianPortal.confirm.message',
      acceptKey: 'configuration.guardianPortal.closeIt',
      danger: true,
    });
    if (isAgreed) {
      const { noteAr, noteEn } = this.form.getRawValue();
      this.save(
        this.api.closeGuardianPortal(noteAr, noteEn),
        'configuration.guardianPortal.nowClosed',
      );
    }
  }

  protected open(): void {
    this.save(this.api.openGuardianPortal(), 'configuration.guardianPortal.nowOpen');
  }

  private save(request: Observable<GuardianPortal>, doneKey: string): void {
    this.saving.set(true);
    request.subscribe({
      next: (portal) => {
        this.saving.set(false);
        this.show(portal);
        this.notifications.success(doneKey);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        if (error.code === GUARDIAN_PORTAL_NOT_CLOSED) {
          this.notifications.warn('configuration.guardianPortal.openedMeanwhile');
          this.load();
          return;
        }
        applyApiErrors(this.form, error);
      },
    });
  }

  private show(portal: GuardianPortal): void {
    this.portal.set(portal);
    this.form.reset({ noteAr: portal.noteAr ?? '', noteEn: portal.noteEn ?? '' });
  }
}
