import { HttpEventType } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ApiError, AuthService } from '@core';
import { FILE_FORMATS, FILE_MAX_BYTES, MB } from '@shared';
import { Observable, Subscription, firstValueFrom } from 'rxjs';
import { iepErrorKey } from './iep.store';
import { isAway } from './record-editing';
import type { SessionFile, SessionFileKind } from './session-file-models';
import { SessionFilesApi } from './session-files.api';
import type { IepSessionRecord } from './session-models';
import { SessionRecordStore } from './session-record.store';

/** What the API takes of each kind. It looks at the content too. */
export const SESSION_FILE_FORMATS: Record<SessionFileKind, { accept: string; maxBytes: number }> = {
  Photo: { accept: FILE_FORMATS.Image.join(','), maxBytes: FILE_MAX_BYTES.Image },
  Video: { accept: FILE_FORMATS.Video.join(','), maxBytes: FILE_MAX_BYTES.Video },
  Audio: { accept: FILE_FORMATS.Audio.join(','), maxBytes: FILE_MAX_BYTES.Audio },
  ReportFile: { accept: '.pdf,.docx,.xlsx', maxBytes: FILE_MAX_BYTES.Pdf },
};

/** Why something about the files was refused, with what its text has in it. */
export interface FileRefusal {
  key: string;
  params: { maxMb: number };
}

/** A file that somebody picked and that is not on the session yet. */
export interface Upload {
  id: number;
  file: File;
  kind: SessionFileKind;
  /** Null while it waits for the one before it. */
  percent: number | null;
  /** It did not arrive. Null while nothing is wrong. */
  refusal: FileRefusal | null;
  /** The same file can be sent again. */
  canRetry: boolean;
  /** Its answer was lost, so it can be on the session all the same. Nothing is sent before a look at that. */
  isLost: boolean;
  /** The files that the session had before it was sent first. */
  before: ReadonlySet<string> | null;
}

/** The connection is gone, so that nobody can tell whether the file arrived. */
export const NOT_KNOWN = 'iep.record.files.notKnown';

/** Of what the last refusal is, by the id of the file, the removal or the required file. */
const REQUIRE = 'require';

/** The files of the open session. They go one after the other. Provided by whoever provides the store of the session. */
@Injectable()
export class SessionFilesStore {
  private readonly api = inject(SessionFilesApi);
  private readonly records = inject(SessionRecordStore);
  private readonly auth = inject(AuthService);

  readonly uploads = signal<readonly Upload[]>([]);
  /** Something is not on the session that the person picked. */
  readonly isUnsent = computed(() => this.uploads().length > 0);
  /** The name of the file that arrived last. */
  readonly arrived = signal<string | null>(null);
  /** The step that is on its way, by the id of what it is about. */
  readonly busy = signal<string | null>(null);
  readonly refusal = signal<(FileRefusal & { of: string }) | null>(null);
  readonly isRequireRefused = computed(() => this.refusal()?.of === REQUIRE);

  private lastId = 0;
  /** The files that are known to be of one of the uploads. */
  private readonly found = new Set<string>();
  private sending: { id: number; request: Subscription } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  add(kind: SessionFileKind, file: File): void {
    const { maxBytes } = SESSION_FILE_FORMATS[kind];
    const isTooLarge = file.size > maxBytes;
    this.arrived.set(null);
    this.uploads.update((all) => [
      ...all,
      {
        id: ++this.lastId,
        file,
        kind,
        percent: null,
        refusal: isTooLarge
          ? this.refusalOf(kind, 'iep.errors.session_files.file_too_large')
          : null,
        canRetry: false,
        isLost: false,
        before: null,
      },
    ]);
    this.sendNext();
  }

  retry(id: number): void {
    // A second tap comes when it is on its way already.
    if (!this.uploads().find((u) => u.id === id)?.canRetry) return;
    this.change(id, { refusal: null, percent: null, canRetry: false });
    this.sendNext();
  }

  /** Takes it back, also while it is on its way. */
  drop(id: number): void {
    const upload = this.uploads().find((u) => u.id === id);
    if (this.sending?.id === id) {
      this.sending.request.unsubscribe();
      this.sending = null;
    }
    // The API had all of it, so it can be on the session all the same.
    if (upload?.isLost || upload?.percent === 100) void this.records.readFiles();
    this.uploads.update((all) => all.filter((u) => u.id !== id));
    this.sendNext();
  }

  /** The page shows another session, or none. */
  leave(): void {
    this.sending?.request.unsubscribe();
    this.sending = null;
    this.uploads.set([]);
    this.arrived.set(null);
    this.refusal.set(null);
  }

  remove(fileId: string, reason: string | null): Promise<boolean> {
    return this.go(fileId, (id) => this.api.remove(id, fileId, reason));
  }

  accept(removalId: string): Promise<boolean> {
    return this.go(removalId, (id) => this.api.accept(id, removalId));
  }

  reject(removalId: string, reason: string): Promise<boolean> {
    return this.go(removalId, (id) => this.api.reject(id, removalId, reason));
  }

  show(fileId: string, isShown: boolean): Promise<boolean> {
    return this.go(fileId, (id) => this.api.show(id, fileId, isShown));
  }

  require(kind: SessionFileKind): Promise<boolean> {
    return this.go(REQUIRE, (id) => this.api.require(id, kind));
  }

  stopRequiring(requiredFileId: string): Promise<boolean> {
    return this.go(REQUIRE, (id) => this.api.stopRequiring(id, requiredFileId));
  }

  private sendNext(): void {
    const next = this.uploads().find((u) => !u.refusal);
    const session = this.records.session();
    if (this.sending || !next || !session) return;
    const before = next.before ?? new Set(session.files.map((f) => f.id));
    this.change(next.id, { percent: 0, before });
    const request = new Subscription();
    this.sending = { id: next.id, request };
    const upload = { ...next, before };
    if (next.isLost) void this.look(upload, request, () => this.send(upload, session.id, request));
    else this.send(upload, session.id, request);
  }

  private send(next: Upload, sessionId: string, request: Subscription): void {
    request.add(
      this.api.add(sessionId, next.kind, next.file).subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.change(next.id, { percent: Math.floor((100 * event.loaded) / event.total) });
          } else if (event.type === HttpEventType.Response) {
            void this.records.takeFiles(event.body!);
            const added = event.body!.files.filter((f) => this.isOf(next, f));
            if (added.length === 1) this.found.add(added[0].id);
            this.end(next);
          }
        },
        error: (e: ApiError) => {
          if (isAway(e)) {
            this.change(next.id, { isLost: true });
            void this.look(next, request, () => this.fail(next, 'iep.record.files.notArrived'));
            return;
          }
          const key =
            e.status === 413
              ? 'iep.errors.session_files.file_too_large'
              : (iepErrorKey(e) ?? 'errors.unavailable');
          this.fail(next, key, false);
        },
      }),
    );
  }

  /** Whether one whose answer was lost is on the session all the same. */
  private async look(of: Upload, request: Subscription, ifNot: () => void): Promise<void> {
    const files = await this.records.readFiles();
    // It was taken back meanwhile, or the page shows another session.
    if (this.sending?.request !== request) return;
    if (!files) return this.fail(of, NOT_KNOWN);
    const there = files.find((f) => this.isOf(of, f));
    if (!there) return ifNot();
    this.found.add(there.id);
    this.end(of);
  }

  /** The API gives no other sign of it. Not by the name: the API cleans and shortens that. */
  private isOf({ before, file, kind }: Upload, stored: SessionFile): boolean {
    return (
      !before?.has(stored.id) &&
      !this.found.has(stored.id) &&
      stored.kind === kind &&
      stored.sizeBytes === file.size &&
      stored.addedBy.id === this.auth.user()?.id
    );
  }

  private fail({ id, kind }: Upload, key: string, canRetry = true): void {
    this.change(id, { refusal: this.refusalOf(kind, key), canRetry });
    this.sending = null;
    this.sendNext();
  }

  private end({ id, file }: Upload): void {
    this.arrived.set(file.name);
    this.sending = null;
    this.uploads.update((all) => all.filter((u) => u.id !== id));
    this.sendNext();
  }

  private change(id: number, change: Partial<Upload>): void {
    this.uploads.update((all) => all.map((u) => (u.id === id ? { ...u, ...change } : u)));
  }

  private refusalOf(kind: SessionFileKind, key: string): FileRefusal {
    return { key, params: { maxMb: SESSION_FILE_FORMATS[kind].maxBytes / MB } };
  }

  /** @returns Whether it was done. */
  private async go(
    of: string,
    call: (sessionId: string) => Observable<IepSessionRecord>,
  ): Promise<boolean> {
    const session = this.records.session();
    if (!session || this.busy()) return false;
    this.busy.set(of);
    this.refusal.set(null);
    try {
      void this.records.takeFiles(await firstValueFrom(call(session.id)));
      return true;
    } catch (e) {
      const error = e as ApiError;
      const key = isAway(error)
        ? 'iep.record.notReached'
        : (iepErrorKey(error) ?? 'errors.unavailable');
      this.refusal.set({ of, key, params: { maxMb: 0 } });
      return false;
    } finally {
      this.busy.set(null);
    }
  }
}
