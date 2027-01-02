import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  DefinitionDetails,
  DefinitionEntryTabs,
  LoadFailed,
  Tag,
  inlineApiErrorKey,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { Observable, Subscription, firstValueFrom } from 'rxjs';
import { P } from '../data-access/permissions';
import {
  SessionAttachment,
  SessionFormVersion,
  SessionFormVersionsPage,
  SessionFormsApi,
  SessionQuestion,
} from '../data-access/session-forms.api';
import { SessionAttachmentsView, SessionQuestionsView } from '../ui/session-form-items';
import { PublishDialog, PublishDialogData } from './publish-dialog';

/** The Draft and the published versions of the session form whose page is open, and what is done with them. */
@Injectable()
export class SessionFormVersions implements DefinitionEntryTabs {
  private readonly api = inject(SessionFormsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly header = SessionFormState;
  readonly component = SessionFormContentTab;
  readonly tabs = signal([
    { key: 'content', labelKey: 'catalog.sessionForms.content' },
  ]).asReadonly();
  readonly changes = signal(0);

  /** The entry, which is the Draft. */
  readonly entry = signal<DefinitionDetails | null>(null);
  /** Null until it is read. */
  readonly page = signal<SessionFormVersionsPage | null>(null);
  readonly failed = signal(false);
  /** From the moment something is sent until the page shows what came of it. */
  readonly busy = signal(false);
  /** Somebody else changed the form, so what was asked for was not done. */
  readonly conflict = signal(false);
  /** Grows each time the page shows what came of an action. */
  readonly settled = signal(0);

  readonly latest = computed<SessionFormVersion | undefined>(() => this.page()?.versions[0]);

  private acted = false;
  private reading?: Subscription;

  read(): void {
    this.reading?.unsubscribe();
    this.acted = false;
    this.entry.set(null);
    this.page.set(null);
    this.busy.set(false);
    this.conflict.set(false);
  }

  /** The versions are read after the entry: a change in between is then refused, and never published unseen. */
  show(entry: DefinitionDetails): void {
    this.entry.set(entry);
    this.load();
  }

  load(): void {
    this.reading?.unsubscribe();
    this.failed.set(false);
    this.reading = this.api.versions(this.entry()!.id).subscribe({
      next: (page) => {
        this.page.set(page);
        this.busy.set(false);
        if (this.acted) this.settled.update((n) => n + 1);
        this.acted = false;
      },
      error: () => {
        this.page.set(null);
        this.busy.set(false);
        this.failed.set(true);
      },
    });
  }

  async publish(): Promise<void> {
    const seen = this.entry()!;
    const ref = this.dialog.open<PublishDialog, PublishDialogData, boolean>(PublishDialog, {
      width: '32rem',
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'dialog',
      data: {
        number: (this.latest()?.number ?? 0) + 1,
        activeIeps: this.page()!.activeIeps,
      },
    });
    const reachesActiveIeps = await firstValueFrom(ref.afterClosed());
    if (reachesActiveIeps === undefined) return;
    this.send(seen, this.api.publish(seen, reachesActiveIeps), 'publish.done');
  }

  async discard(): Promise<void> {
    const seen = this.entry()!;
    const ok = await this.confirm.ask({
      titleKey: 'catalog.sessionForms.discard.title',
      messageKey: 'catalog.sessionForms.discard.message',
      acceptKey: 'catalog.sessionForms.discard.action',
      params: { n: this.latest()!.number },
      danger: true,
    });
    if (ok) this.send(seen, this.api.discardDraft(seen), 'discard.done');
  }

  async apply(): Promise<void> {
    const seen = this.entry()!;
    const { number } = this.latest()!;
    const { activeIeps } = this.page()!;
    const ok = await this.confirm.ask({
      titleKey: 'catalog.sessionForms.apply.title',
      messageKey: `catalog.sessionForms.apply.${activeIeps ? 'message' : 'noneActive'}`,
      acceptKey: 'catalog.sessionForms.apply.action',
      params: { n: activeIeps, version: number },
    });
    if (ok) this.send(seen, this.api.applyToActive(seen, number), 'apply.done');
  }

  private send(seen: DefinitionDetails, request: Observable<unknown>, done: string): void {
    this.busy.set(true);
    this.conflict.set(false);
    const isOpen = () => this.entry()?.id === seen.id;
    request.subscribe({
      next: () => {
        this.notifications.success(`catalog.sessionForms.${done}`);
        if (isOpen()) this.readAgain();
      },
      error: (error: ApiError) => {
        const key = inlineApiErrorKey(error);
        if (key) this.notifications.error(key, error.args);
        if (!isOpen()) return;
        const conflict = error.code === 'common.concurrency_conflict';
        this.conflict.set(conflict);
        // What the page shows is no longer so.
        if (conflict || key) this.readAgain();
        else this.busy.set(false);
      },
    });
  }

  private readAgain(): void {
    this.acted = true;
    this.changes.update((n) => n + 1);
  }
}

/** How the form stands, above the tabs of its page, and what the Head Supervisor can do about it. */
@Component({
  selector: 'app-session-form-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, LoadFailed, Tag, MatButton, WaitsDirective],
  template: `
    @if (form.conflict()) {
      <div class="alert alert-warning" role="alert">
        {{ 'catalog.sessionForms.conflict' | transloco }}
      </div>
    }
    @if (form.failed()) {
      <app-load-failed (retry)="form.load()" />
    } @else if (form.page(); as page) {
      <section class="card" [attr.aria-label]="'catalog.sessionForms.state.label' | transloco">
        <div #state class="state" tabindex="-1">
          @if (form.latest(); as latest) {
            <p>
              @if (page.hasUnpublishedChanges) {
                <app-tag tone="waiting">{{
                  'catalog.sessionForms.marks.changed' | transloco
                }}</app-tag>
              }
              {{
                'catalog.sessionForms.state.published'
                  | transloco: { n: latest.number, date: (latest.publishedAt | appDate) }
              }}
            </p>
            @if (page.hasUnpublishedChanges) {
              <p>{{ 'catalog.sessionForms.state.changed' | transloco }}</p>
            }
            @if (!latest.reachesActiveIeps) {
              <p>{{ 'catalog.sessionForms.state.newOnly' | transloco: { n: latest.number } }}</p>
            }
          } @else {
            <p>
              <app-tag tone="waiting">{{
                'catalog.sessionForms.marks.neverPublished' | transloco
              }}</app-tag>
              {{ 'catalog.sessionForms.state.neverPublished' | transloco }}
            </p>
          }
        </div>
        @if (canManage()) {
          <div class="actions">
            @if (page.hasUnpublishedChanges) {
              <button
                matButton="filled"
                type="button"
                [appWaits]="form.busy()"
                (click)="form.publish()"
              >
                {{ 'catalog.sessionForms.publish.action' | transloco }}
              </button>
            }
            @if (page.hasUnpublishedChanges && form.latest()) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="form.busy()"
                (click)="form.discard()"
              >
                {{ 'catalog.sessionForms.discard.action' | transloco }}
              </button>
            }
            @if (form.latest() && !form.latest()!.reachesActiveIeps) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="form.busy()"
                (click)="form.apply()"
              >
                {{ 'catalog.sessionForms.apply.action' | transloco }}
              </button>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 16px;
    }
    .alert {
      margin-block-end: 16px;
    }
    p {
      margin: 0 0 8px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class SessionFormState {
  private readonly auth = inject(AuthService);
  protected readonly form = inject(SessionFormVersions);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.specialEducationManage));
  private readonly state = viewChild<ElementRef<HTMLElement>>('state');

  constructor() {
    // The button that was pressed is gone, so the focus goes to what came of it.
    effect(() => {
      if (this.form.settled()) untracked(() => this.state()?.nativeElement.focus());
    });
  }
}

/** The questions and the required attachments of the Draft or of a version. */
@Component({
  selector: 'app-session-form-asks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, SessionQuestionsView, SessionAttachmentsView],
  template: `
    <h3>{{ 'catalog.fields.questions' | transloco }}</h3>
    @if (questions().length) {
      <app-session-questions-view [value]="questions()" />
    } @else {
      <p class="muted">{{ 'catalog.sessionForms.noQuestions' | transloco }}</p>
    }
    <h3>{{ 'catalog.fields.requiredAttachments' | transloco }}</h3>
    @if (attachments().length) {
      <app-session-attachments-view [value]="attachments()" />
    } @else {
      <p class="muted">{{ 'catalog.sessionForms.noAttachments' | transloco }}</p>
    }
  `,
  styles: `
    h3 {
      margin: 16px 0 8px;
      font-size: 14px;
    }
    p {
      margin: 0;
    }
  `,
})
export class SessionFormAsks {
  readonly questions = input.required<SessionQuestion[]>();
  readonly attachments = input.required<SessionAttachment[]>();
}

/** What the form asks: the published version with the Draft beside it, and the earlier versions. */
@Component({
  selector: 'app-session-form-content-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    PersonNamePipe,
    Tag,
    MatExpansionModule,
    SessionFormAsks,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    @if (form.page(); as page) {
      <div class="columns">
        <section class="card published">
          @if (form.latest(); as latest) {
            <h2 class="card-title">
              {{ 'catalog.sessionForms.publishedVersion' | transloco: { n: latest.number } }}
            </h2>
            <app-session-form-asks
              [questions]="latest.questions"
              [attachments]="latest.requiredAttachments"
            />
          } @else {
            <h2 class="card-title">
              {{ 'catalog.sessionForms.marks.neverPublished' | transloco }}
            </h2>
            <p class="muted">{{ 'catalog.sessionForms.state.neverPublished' | transloco }}</p>
          }
        </section>
        @if (page.hasUnpublishedChanges) {
          <section class="card draft">
            <h2 class="card-title">{{ 'catalog.sessionForms.draft' | transloco }}</h2>
            <app-session-form-asks [questions]="questions()" [attachments]="attachments()" />
          </section>
        }
      </div>
      @if (page.versions.length > 1) {
        <h2 class="card-title">{{ 'catalog.sessionForms.earlier' | transloco }}</h2>
        <mat-accordion>
          @for (v of page.versions.slice(1); track v.number) {
            <mat-expansion-panel>
              <mat-expansion-panel-header>
                <mat-panel-title>{{
                  'catalog.sessionForms.version' | transloco: { n: v.number }
                }}</mat-panel-title>
                <mat-panel-description
                  >{{ v.publishedAt | appDate }} ·
                  <bdi>{{ (v | personName: 'publishedBy') ?? '—' }}</bdi>
                </mat-panel-description>
              </mat-expansion-panel-header>
              <ng-template matExpansionPanelContent>
                <app-tag>{{
                  'catalog.sessionForms.publish.' +
                    (v.reachesActiveIeps ? 'alsoActive' : 'newOnly') +
                    '.label' | transloco
                }}</app-tag>
                <app-session-form-asks
                  [questions]="v.questions"
                  [attachments]="v.requiredAttachments"
                />
              </ng-template>
            </mat-expansion-panel>
          }
        </mat-accordion>
      }
    } @else if (form.failed()) {
      <!-- The way to try again is above the tabs. -->
      <p class="muted">{{ 'common.loadFailed' | transloco }}</p>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block-start: 16px;
    }
    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      gap: 16px;
      margin-block-end: 24px;
    }
    /* They stand beside each other, not below. */
    .columns .card {
      margin-block-start: 0;
    }
  `,
})
export class SessionFormContentTab {
  protected readonly form = inject(SessionFormVersions);
  /** The one tab there is. */
  readonly tab = input.required<string>();

  protected readonly questions = computed(
    () => (this.form.entry()?.attributes['questions'] ?? []) as SessionQuestion[],
  );
  protected readonly attachments = computed(
    () => (this.form.entry()?.attributes['requiredAttachments'] ?? []) as SessionAttachment[],
  );
}
