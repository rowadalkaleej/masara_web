import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import {
  DefinitionApis,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  apiErrorKey,
  clearApiErrors,
  refuseDefinition,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { Subscription } from 'rxjs';
import {
  ChecklistDetails,
  ChecklistLoadPreview,
  ChecklistsApi,
  MAX_CHECKLIST_FILE_BYTES,
} from '../data-access/checklists.api';
import { ChecklistFields, checklistForm, checklistInput, showChecklist } from './checklist-fields';
import { Message } from './checklist-file';
import { ChecklistLoadPreviewView } from './checklist-load-preview';
import { CATALOG_ABOVE } from '../ui/pages-above';

const TOO_LARGE = 'catalog.errors.checklist_file.too_large';
const TEMPLATE_NAME = 'checklist-template.xlsx';

/**
 * Loads a checklist from an Excel file: a new one, or a new version of the one in the route. The file is shown as it
 * was read first, and nothing is saved until that is confirmed. The fields and the file stay whatever is refused.
 */
@Component({
  selector: 'app-checklist-load-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    LoadFailed,
    ChecklistFields,
    ChecklistLoadPreviewView,
    MatButton,
    MatIcon,
    MatProgressBar,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="
        (id() ? 'catalog.checklists.load.titleVersion' : 'catalog.checklists.load.title')
          | transloco
      "
      [subtitle]="checklist() ? (checklist()! | localName) : undefined"
      [above]="above"
    />
    @switch (state()) {
      @case ('loading') {
        <app-skeleton kind="form" />
      }
      @case ('failed') {
        <app-load-failed (retry)="read()" />
      }
      @default {
        @if (checklist(); as c) {
          <div class="version-note alert alert-info">
            {{
              'catalog.checklists.load.makesVersion'
                | transloco: { n: c.currentVersion, next: c.currentVersion + 1 }
            }}
          </div>
        }
        <form [formGroup]="form" novalidate>
          <div class="card">
            <app-checklist-fields [form]="form" [checklist]="checklist()" />
          </div>

          <section class="card">
            <h2 class="card-title">{{ 'catalog.checklists.load.file' | transloco }}</h2>
            <p class="muted">{{ 'catalog.checklists.load.fileHint' | transloco }}</p>
            <button
              matButton="outlined"
              type="button"
              class="template"
              [appWaits]="downloading()"
              (click)="download()"
            >
              <mat-icon svgIcon="download" />
              {{ 'catalog.checklists.load.template' | transloco }}
            </button>
            @if (templateFailed()) {
              <div class="error" role="alert">
                {{ 'catalog.checklists.load.templateFailed' | transloco }}
              </div>
            }
            <div
              class="drop"
              [class.over]="dragging()"
              (dragover)="over($event)"
              (dragleave)="leave($event)"
              (drop)="drop($event)"
            >
              <button
                matButton="outlined"
                type="button"
                class="choose"
                [appWaits]="busy() === 'load'"
                (click)="picker.click()"
              >
                <mat-icon svgIcon="upload_file" />
                {{
                  (file()
                    ? 'catalog.checklists.load.chooseAgain'
                    : 'catalog.checklists.load.choose'
                  ) | transloco
                }}
              </button>
              <input
                #picker
                class="cdk-visually-hidden"
                type="file"
                tabindex="-1"
                accept=".xlsx"
                [attr.aria-label]="'catalog.checklists.load.choose' | transloco"
                (change)="pick(picker)"
              />
              @if (file(); as chosen) {
                <bdi class="name">{{ chosen.name }}</bdi>
              } @else {
                <span class="muted">{{ 'catalog.checklists.load.drop' | transloco }}</span>
              }
            </div>
            @if (fileError(); as e) {
              <div class="error file-error" id="load-file-error" role="alert">
                {{ e | transloco }}
              </div>
            }
          </section>

          @if (preview(); as p) {
            <app-checklist-load-preview [preview]="p" />
          }

          <div class="bar in-reach">
            @if (busy()) {
              <mat-progress-bar mode="indeterminate" [attr.aria-label]="status().key | transloco" />
            }
            @for (e of formErrors(); track e) {
              <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
            }
            @if (conflict()) {
              <div class="alert alert-danger" role="alert">
                <span id="load-conflict">{{ 'catalog.checklists.load.conflict' | transloco }}</span>
                <button type="button" class="reload link-button" (click)="read()">
                  {{ 'catalog.checklists.load.reload' | transloco }}
                </button>
              </div>
            }
            <div class="actions">
              <span
                class="status"
                id="load-status"
                [class.stop]="preview()?.errors?.length"
                role="status"
                >{{ status().key | transloco: status().args }}</span
              >
              <a matButton [routerLink]="cancelLink()">{{ 'common.cancel' | transloco }}</a>
              <button
                matButton="outlined"
                type="button"
                class="check"
                [appWaits]="!!busy()"
                [notNow]="!readable() && (fileError() ? '#load-file-error' : '#load-status')"
                (click)="check()"
              >
                {{ 'catalog.checklists.load.check' | transloco }}
              </button>
              <button
                matButton="filled"
                type="button"
                class="confirm"
                [appWaits]="!!busy()"
                [notNow]="conflict() ? '#load-conflict' : !canConfirm() && '#load-status'"
                (click)="confirm()"
              >
                {{ 'catalog.checklists.load.confirm' | transloco }}
              </button>
            </div>
          </div>
        </form>
      }
    }
  `,
  styles: `
    app-checklist-load-preview {
      margin-block-start: 16px;
    }
    .drop {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin-block-start: 16px;
      padding: 24px 16px;
      border: 2px dashed var(--color-border-strong);
      border-radius: var(--radius-md);
      background: var(--color-surface-muted);
    }
    .over {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
    .name {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .error {
      margin-block-start: 8px;
      font-weight: 500;
      color: var(--color-danger);
    }
    /* The preview is long: whether it can be confirmed, and why not, stays in sight. */
    .bar {
      position: sticky;
      inset-block-end: 0;
      z-index: 2;
      margin-block-start: 16px;
      padding: 12px 16px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .status {
      flex: 1 1 16rem;
      font-weight: 600;
    }
    .stop {
      color: var(--color-danger);
    }
  `,
})
export class ChecklistLoadPage implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ChecklistsApi);
  private readonly apis = inject(DefinitionApis);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  /** From the route: the checklist that gets a new version; absent for a new one. */
  readonly id = input<string>();
  protected readonly above = [
    CATALOG_ABOVE,
    { labelKey: 'catalog.checklists.title', link: '/catalog/checklists' },
  ];

  protected readonly state = signal<'loading' | 'failed' | 'ready'>('loading');
  /** As it was read; null for a new one. */
  protected readonly checklist = signal<ChecklistDetails | null>(null);
  protected readonly form = checklistForm();

  protected readonly file = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);
  protected readonly preview = signal<ChecklistLoadPreview | null>(null);
  protected readonly busy = signal<'preview' | 'load' | null>(null);
  protected readonly dragging = signal(false);
  protected readonly conflict = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  protected readonly downloading = signal(false);
  protected readonly templateFailed = signal(false);

  private checking?: Subscription;
  /** Grows with every file chosen, so that one that is read late does not replace a later one. */
  private picked = 0;
  private loaded = false;

  protected readonly readable = computed(
    () => !!this.file() && this.file()!.size <= MAX_CHECKLIST_FILE_BYTES,
  );
  protected readonly canConfirm = computed(() => !!this.preview()?.canConfirm && !this.conflict());
  /** Where the load stands, and so why it cannot be confirmed yet. */
  protected readonly status = computed((): Message => {
    const key = (name: string) => `catalog.checklists.load.status.${name}`;
    const preview = this.preview();
    if (this.busy()) return { key: key(this.busy() === 'load' ? 'loading' : 'checking') };
    if (preview?.errors.length) {
      return { key: key('errors'), args: { n: preview.errors.length } };
    }
    if (preview) return { key: key('ready'), args: { n: preview.rows.length } };
    return { key: key(this.readable() ? 'unchecked' : 'noFile') };
  });
  protected readonly cancelLink = computed(() =>
    this.id() ? ['/catalog/checklists', this.id()] : ['/catalog/checklists'],
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.picked++);
  }

  ngOnInit(): void {
    if (this.id()) {
      this.read();
    } else {
      this.state.set('ready');
    }
  }

  /** Reads the checklist and starts the fields from it. A file that was chosen before is checked against it. */
  protected read(): void {
    this.state.set('loading');
    this.apis
      .for('catalog.checklist')
      .get(this.id()!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          showChecklist(this.form, d as ChecklistDetails);
          this.checklist.set(d as ChecklistDetails);
          this.conflict.set(false);
          this.state.set('ready');
          this.check();
        },
        error: () => this.state.set('failed'),
      });
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return !this.loaded && (this.form.dirty || !!this.file());
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  protected download(): void {
    this.downloading.set(true);
    this.templateFailed.set(false);
    this.api
      .template()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          const url = URL.createObjectURL(blob);
          const link = this.document.createElement('a');
          link.href = url;
          link.download = TEMPLATE_NAME;
          link.click();
          // The browser reads the URL after this turn.
          setTimeout(() => URL.revokeObjectURL(url));
        },
        error: () => {
          this.downloading.set(false);
          this.templateFailed.set(true);
        },
      });
  }

  protected over(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected leave(event: DragEvent): void {
    const zone = event.currentTarget as Node;
    // Moving onto something inside the zone leaves nothing.
    if (!zone.contains(event.relatedTarget as Node | null)) this.dragging.set(false);
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const files = event.dataTransfer?.files;
    if (this.busy() === 'load' || !files?.length) return;
    if (files.length > 1) {
      this.fileError.set('catalog.checklists.load.oneFile');
    } else {
      void this.take(files[0]);
    }
  }

  protected pick(picker: HTMLInputElement): void {
    const file = picker.files?.[0];
    // Cleared so that choosing the same file again, once it is fixed, is noticed.
    picker.value = '';
    if (file) void this.take(file);
  }

  /** Keeps what the file holds now: what is confirmed is what was shown, whatever happens to it on the disk. */
  private async take(chosen: File): Promise<void> {
    const turn = ++this.picked;
    this.forgetPreview();
    this.file.set(null);
    let file = chosen;
    if (chosen.size > MAX_CHECKLIST_FILE_BYTES) {
      this.fileError.set(TOO_LARGE);
    } else {
      try {
        file = new File([await chosen.arrayBuffer()], chosen.name, { type: chosen.type });
      } catch {
        if (turn === this.picked) this.fileError.set('catalog.checklists.load.unreadable');
        return;
      }
    }
    if (turn !== this.picked) return;
    this.file.set(file);
    this.check();
  }

  private forgetPreview(): void {
    this.checking?.unsubscribe();
    this.busy.set(null);
    this.preview.set(null);
    this.fileError.set(null);
    this.formErrors.set([]);
  }

  /** Whether the fields can be sent. Those that cannot say why. */
  private fieldsReady(): boolean {
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.formErrors.set(this.form.invalid ? ['catalog.checklists.load.fieldsFirst'] : []);
    return !this.form.invalid;
  }

  protected check(): void {
    const file = this.file();
    if (!file || !this.readable() || this.busy() === 'load') return;
    this.forgetPreview();
    if (!this.fieldsReady()) return;
    this.busy.set('preview');
    this.checking = this.api
      .previewLoad(this.id() ?? null, checklistInput(this.form, !this.checklist()), file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          this.busy.set(null);
          this.preview.set(preview);
        },
        error: (error: ApiError) => this.refuse(error),
      });
  }

  protected confirm(): void {
    const file = this.file();
    if (!file || !this.canConfirm() || this.busy() || !this.fieldsReady()) return;
    this.busy.set('load');
    this.api
      .load(this.checklist(), checklistInput(this.form, !this.checklist()), file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.loaded = true;
          this.notifications.success('catalog.checklists.load.done');
          void this.router.navigate(['/catalog/checklists', saved.id], {
            queryParams: { tab: 'items' },
          });
        },
        error: (error: ApiError) => this.refuse(error),
      });
  }

  /** Nothing was saved. The fields and the file stay, whatever the reason. */
  private refuse(error: ApiError): void {
    this.busy.set(null);
    const preview = error.args?.['preview'] as ChecklistLoadPreview | undefined;
    if (preview) {
      // The catalog changed since the preview: this is how the same file reads now.
      this.preview.set(preview);
      this.formErrors.set([apiErrorKey(error.code)]);
    } else if (error.code === 'common.concurrency_conflict') {
      this.conflict.set(true);
    } else if (error.status === 413) {
      this.fileError.set(TOO_LARGE);
    } else if (error.code === 'validation.failed') {
      const errors = error.errors ?? [];
      const ofFile = errors.find((e) => e.field === 'file');
      if (ofFile) this.fileError.set(apiErrorKey(ofFile.code));
      this.formErrors.set(
        refuseDefinition(this.form, { ...error, errors: errors.filter((e) => e !== ofFile) }),
      );
    } else {
      this.formErrors.set(refuseDefinition(this.form, error));
    }
  }
}
