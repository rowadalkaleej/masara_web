import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@core';
import { DefinitionDetails, DefinitionMarks } from '@shared';
import { Observable, catchError, map, of } from 'rxjs';

/** When a question is shown, as the API names it. */
export const QUESTION_TIMINGS = ['BeforeSession', 'DuringOrAfterSession'] as const;
/** The kinds of file a required attachment can ask for. */
export const FILE_KINDS = ['Audio', 'Video', 'Photo', 'ReportFile'] as const;

/** The API gives an item its id. Without one it is new, so an item that has one must be sent back with it. */
export interface SessionQuestion {
  id?: string;
  text: { ar: string; en: string };
  timing: (typeof QUESTION_TIMINGS)[number] | null;
  required: boolean;
}

export interface SessionAttachment {
  id?: string;
  fileKind: (typeof FILE_KINDS)[number];
}

/** What was published. It never changes, but for reaching the Active IEPs later. */
export interface SessionFormVersion {
  number: number;
  publishedAt: string;
  /** Null when the system published it. */
  publishedByName: string | null;
  publishedByNameEn: string | null;
  reachesActiveIeps: boolean;
  /** When it was applied to the Active IEPs. Null when it reached them at once, or does not. */
  appliedAt: string | null;
  appliedByName: string | null;
  appliedByNameEn: string | null;
  questions: SessionQuestion[];
  requiredAttachments: SessionAttachment[];
}

export interface SessionFormVersionsPage {
  /** The Draft, which is the entry itself, is not what the latest version has. Also when there is no version. */
  hasUnpublishedChanges: boolean;
  /** How many Active IEPs have the form. */
  activeIeps: number;
  /** The newest first. None: the form was never published. */
  versions: SessionFormVersion[];
}

type Seen = Pick<DefinitionDetails, 'id' | 'version'>;

/** Publishing a session form. Each change is refused when somebody else changed the form since it was `seen`. */
@Injectable({ providedIn: 'root' })
export class SessionFormsApi implements DefinitionMarks {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1/catalog/session-forms`;

  /** The forms that are not published as they are, by id, each with the translation key of its mark. None when they cannot be read. */
  marks(): Observable<ReadonlyMap<string, string>> {
    return this.http.get<{ id: string; isPublished: boolean }[]>(`${this.base}/drafts`).pipe(
      map(
        (drafts) =>
          new Map(
            drafts.map((d) => [
              d.id,
              `catalog.sessionForms.marks.${d.isPublished ? 'changed' : 'neverPublished'}`,
            ]),
          ),
      ),
      catchError(() => of(new Map<string, string>())),
    );
  }

  versions(id: string): Observable<SessionFormVersionsPage> {
    return this.http.get<SessionFormVersionsPage>(`${this.base}/${id}/versions`);
  }

  publish(seen: Seen, reachesActiveIeps: boolean): Observable<unknown> {
    return this.post(seen, 'publish', { reachesActiveIeps });
  }

  discardDraft(seen: Seen): Observable<unknown> {
    return this.post(seen, 'discard-draft', null);
  }

  applyToActive(seen: Seen, number: number): Observable<unknown> {
    return this.post(seen, `versions/${number}/apply-to-active`, null);
  }

  private post({ id, version }: Seen, action: string, body: unknown): Observable<unknown> {
    return this.http.post(`${this.base}/${id}/${action}`, body, {
      headers: { 'If-Match': `"${version}"` },
    });
  }
}
