import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  FileAccess,
  HasUnsavedChanges,
  StoredFile,
  Tag,
  WaitsDirective,
  Sentence,
} from '@shared';
import { iepErrorKey } from '../data-access/iep.store';
import { NOTE_MAX } from '../data-access/models';
import { SESSION_FILE_KINDS, SessionFile } from '../data-access/session-file-models';
import { SessionFilesApi } from '../data-access/session-files.api';
import { SessionFilesStore } from '../data-access/session-files.store';
import { IepSessionRecord } from '../data-access/session-models';
import { textControl } from '../feature-iep/controls';
import { FormInPlace } from '../feature-iep/form-in-place';
import { WrittenField } from '../feature-iep/section-form';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe, leadTo } from '../ui/iep-ui';
import { PastRemovals, RemovalText } from './file-removals';
import { FileUploads } from './file-uploads';

/**
 * The files of a session: which it needs, which it has, and what waits for a Supervisor's decision about one. Who may, adds a file,
 * removes it, requires one or shows it to the guardian here.
 */
@Component({
  selector: 'app-session-files',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    FileUploads,
    IepIsolatedPipe,
    IepPersonPipe,
    MatButton,
    PastRemovals,
    RemovalText,
    StoredFile,
    Tag,
    TranslocoPipe,
    WrittenField,
    WaitsDirective,
    Sentence,
  ],
  template: `
    @let s = session();
    <section class="card">
      <h2 #title class="card-title" tabindex="-1">{{ 'iep.record.files.title' | transloco }}</h2>
      @if (s.requiredFiles.length) {
        <h3>{{ 'iep.record.files.needed' | transloco }}</h3>
        <ul class="needed">
          @for (r of s.requiredFiles; track $index) {
            <li>
              {{ 'iep.record.files.kinds.' + r.kind | transloco }}
              <app-tag [tone]="r.isMissing ? 'waiting' : 'success'">{{
                (r.isMissing ? 'iep.record.files.missing' : 'iep.record.files.there') | transloco
              }}</app-tag>
              @if (r.canRemove) {
                <button
                  matButton
                  type="button"
                  [appWaits]="!!store.busy()"
                  (click)="stopRequiring(r.id!)"
                >
                  {{ 'iep.record.files.stopRequiring' | transloco }}
                  <span class="cdk-visually-hidden">{{
                    'iep.record.files.kinds.' + r.kind | transloco
                  }}</span>
                </button>
              }
            </li>
          }
        </ul>
      }
      @if (files().length) {
        <ul class="files">
          @for (f of files(); track f.id) {
            <li>
              <app-stored-file [file]="f.access" />
              <p class="muted">
                {{ 'iep.record.files.kinds.' + f.kind | transloco }} ·
                <app-sentence
                  key="iep.record.byAt"
                  [params]="{
                    name: (f.addedBy | iepPerson | iepIsolated),
                    at: (f.addedAt | appDate: 'datetime' | iepIsolated),
                  }"
                />
              </p>
              @if (f.isAddedAfterSigning) {
                <app-tag>{{ 'iep.record.files.afterSigning' | transloco }}</app-tag>
              }
              @if (f.isShownToGuardian) {
                <app-tag tone="information">{{ 'iep.record.files.shown' | transloco }}</app-tag>
              }
              @if (f.waiting; as r) {
                <div class="waiting">
                  <strong>{{
                    (r.canDecide ? 'iep.record.files.decide' : 'iep.record.files.removalWaits')
                      | transloco
                  }}</strong>
                  <app-removal-text [removal]="r" />
                  @if (r.canDecide) {
                    @if (place.opened() === r.id) {
                      <form
                        class="form"
                        (submit)="$event.preventDefault(); reject(r.id)"
                        novalidate
                      >
                        <app-written-field
                          [label]="'iep.record.changes.rejectReason' | transloco"
                          [inputId]="'reason-' + r.id"
                          [control]="reason"
                          [max]="max"
                          [required]="true"
                        />
                        <div class="actions">
                          <button
                            matButton="outlined"
                            type="button"
                            [appWaits]="!!store.busy()"
                            (click)="place.close()"
                          >
                            {{ 'common.cancel' | transloco }}
                          </button>
                          <button matButton="filled" type="submit" [appWaits]="!!store.busy()">
                            {{ 'iep.record.files.keep' | transloco }}
                          </button>
                        </div>
                      </form>
                    } @else {
                      <div class="actions">
                        <button
                          matButton="filled"
                          type="button"
                          [appWaits]="!!store.busy()"
                          (click)="accept(r.id, f.fileName)"
                        >
                          {{ 'iep.record.files.accept' | transloco }}
                        </button>
                        <button
                          matButton="outlined"
                          type="button"
                          [appWaits]="!!store.busy()"
                          (click)="write(r.id)"
                        >
                          {{ 'iep.record.files.keep' | transloco }}
                        </button>
                      </div>
                    }
                  }
                </div>
              }
              @if (place.opened() === f.id && f.canRemove) {
                <form class="form" (submit)="$event.preventDefault(); sendRemoval(f)" novalidate>
                  @if (f.removalNeeds === 'Decision') {
                    <p>{{ 'iep.record.files.staysUntil' | transloco }}</p>
                  }
                  <app-written-field
                    [label]="'iep.record.files.removeReason' | transloco"
                    [inputId]="'reason-' + f.id"
                    [control]="reason"
                    [max]="max"
                    [required]="true"
                  />
                  <div class="actions">
                    <button
                      matButton="outlined"
                      type="button"
                      [appWaits]="!!store.busy()"
                      (click)="place.close()"
                    >
                      {{ 'common.cancel' | transloco }}
                    </button>
                    <button matButton="filled" type="submit" [appWaits]="!!store.busy()">
                      {{ removeKey(f) | transloco }}
                    </button>
                  </div>
                </form>
              } @else if ((f.canRemove && !f.waiting) || f.canShow) {
                <div class="actions">
                  @if (f.canShow) {
                    <!-- One button, so that the focus stays on it. -->
                    <button
                      matButton="outlined"
                      type="button"
                      [appWaits]="!!store.busy()"
                      (click)="store.show(f.id, !f.isShownToGuardian)"
                    >
                      {{
                        (f.isShownToGuardian ? 'iep.record.files.hide' : 'iep.record.files.show')
                          | transloco
                      }}
                      <span class="cdk-visually-hidden">{{ f.fileName }}</span>
                    </button>
                  }
                  @if (f.canRemove && !f.waiting) {
                    <!-- While a proposal waits, the buttons of the decision stand above. -->
                    <button
                      matButton="outlined"
                      type="button"
                      [appWaits]="!!store.busy()"
                      (click)="remove(f)"
                    >
                      {{ removeKey(f) | transloco }}
                      <span class="cdk-visually-hidden">{{ f.fileName }}</span>
                    </button>
                  }
                </div>
              }
              @if (store.refusal(); as e) {
                @if (e.of === f.id || e.of === f.waiting?.id) {
                  <div class="alert alert-danger" role="alert">
                    <app-sentence [key]="e.key" [params]="e.params" />
                  </div>
                }
              }
            </li>
          }
        </ul>
      } @else {
        <p class="muted">{{ 'iep.record.files.none' | transloco }}</p>
      }
      @if (lostRefusal(); as e) {
        <div class="alert alert-danger" role="alert">
          <app-sentence [key]="e.key" [params]="e.params" />
        </div>
      }
      @if (s.files.length && s.areFilesOfGroup) {
        <p>{{ 'iep.record.files.ofGroup' | transloco }}</p>
      } @else if (canShowAny()) {
        <p class="muted">{{ 'iep.record.files.guardianHint' | transloco }}</p>
      }
      @if (s.canAddFile) {
        <app-file-uploads class="part" [sessionId]="s.id" />
      }
      @if (s.canRequireFile) {
        <div class="part">
          <h3 [id]="'require-file-' + s.id">{{ 'iep.record.files.require' | transloco }}</h3>
          <p class="muted">{{ 'iep.record.files.requireHint' | transloco }}</p>
          <div class="kinds" role="group" [attr.aria-labelledby]="'require-file-' + s.id">
            @for (kind of kinds; track kind) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="!!store.busy()"
                (click)="store.require(kind)"
              >
                {{ 'iep.record.files.kinds.' + kind | transloco }}
              </button>
            }
          </div>
        </div>
      }
      @if (past().length) {
        <app-past-removals class="part" [removals]="past()" [session]="s" />
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      p {
        margin: 0;
      }
      .needed,
      .files {
        margin: 0 0 12px;
        padding: 0;
        list-style: none;
      }
      .needed li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        min-block-size: 32px;
      }
      .files > li {
        display: grid;
        justify-items: start;
        gap: 4px;
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      .waiting {
        display: grid;
        gap: 4px;
        padding-inline-start: 12px;
        border-inline-start: 4px solid var(--color-gold);
      }
      .form,
      .alert {
        inline-size: 100%;
        margin: 8px 0 0;
      }
      .actions,
      .kinds {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-start: 8px;
      }
      .part {
        display: block;
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
    `,
  ],
})
export class SessionFiles implements HasUnsavedChanges {
  private readonly api = inject(SessionFilesApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  protected readonly store = inject(SessionFilesStore);

  readonly session = input.required<IepSessionRecord>();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly kinds = SESSION_FILE_KINDS;
  protected readonly max = NOTE_MAX;
  protected readonly reason = textControl(NOTE_MAX);
  /** The id of the file or of the removal whose reason is written. */
  protected readonly place = new FormInPlace<string>(() => this.title().nativeElement.focus());

  protected readonly files = computed(() => {
    const { id, files, fileRemovals, canSetGuardianView } = this.session();
    return files.map((f) => ({
      ...f,
      waiting: fileRemovals.find((r) => r.status === 'Waiting' && r.fileId === f.id),
      access: {
        id: f.id,
        fileName: f.fileName,
        read: () => this.api.file(id, f.id),
        // Only a Supervisor sets what the guardian sees, and only a Supervisor reads the log.
        openings: canSetGuardianView ? () => this.api.openings(id, f.id) : null,
        errorKey: iepErrorKey,
      } satisfies FileAccess,
    }));
  });
  protected readonly past = computed(() =>
    this.session().fileRemovals.filter((r) => r.status !== 'Waiting'),
  );
  protected readonly canShowAny = computed(() => this.session().files.some((f) => f.canShow));
  /** Of a refusal that no file on the page is about. */
  protected readonly lostRefusal = computed(() => {
    const refusal = this.store.refusal();
    const isShown = this.files().some((f) => [f.id, f.waiting?.id].includes(refusal?.of));
    return isShown ? null : refusal;
  });

  hasUnsavedChanges(): boolean {
    return !!this.place.opened() && this.reason.dirty;
  }

  focus(): void {
    leadTo(this.title().nativeElement);
  }

  protected removeKey({ removalNeeds }: SessionFile): string {
    return `iep.record.files.${removalNeeds === 'Decision' ? 'propose' : 'remove'}`;
  }

  protected write(id: string): void {
    this.reason.reset();
    this.place.open(id);
  }

  protected async remove(file: SessionFile): Promise<void> {
    if (file.removalNeeds) {
      this.write(file.id);
      return;
    }
    const isSure = await this.confirm.ask({
      titleKey: 'iep.record.files.confirm.title',
      messageKey: 'iep.record.files.confirm.message',
      params: { name: file.fileName },
      acceptKey: 'iep.record.files.remove',
      danger: true,
    });
    if (isSure && (await this.store.remove(file.id, null))) this.tell('removed');
  }

  protected async sendRemoval({ id, removalNeeds }: SessionFile): Promise<void> {
    if (!this.isWritten()) return;
    if (await this.store.remove(id, this.reason.value.trim())) {
      this.tell(removalNeeds === 'Decision' ? 'proposed' : 'removed');
    }
  }

  protected async accept(removalId: string, name: string): Promise<void> {
    const isSure = await this.confirm.ask({
      titleKey: 'iep.record.files.confirmAccept.title',
      messageKey: 'iep.record.files.confirmAccept.message',
      params: { name },
      acceptKey: 'iep.record.files.accept',
      danger: true,
    });
    if (isSure && (await this.store.accept(removalId))) this.tell('removed');
  }

  protected async reject(removalId: string): Promise<void> {
    if (!this.isWritten()) return;
    if (await this.store.reject(removalId, this.reason.value.trim())) this.tell('kept');
  }

  protected async stopRequiring(requiredFileId: string): Promise<void> {
    if (await this.store.stopRequiring(requiredFileId)) this.title().nativeElement.focus();
  }

  private isWritten(): boolean {
    this.reason.markAsTouched();
    return this.reason.valid;
  }

  /** What had the focus is gone. */
  private tell(key: 'removed' | 'proposed' | 'kept'): void {
    this.notifications.success(`iep.record.files.said.${key}`);
    this.place.close();
  }
}
