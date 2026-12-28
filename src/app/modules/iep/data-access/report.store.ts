import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, NotificationService } from '@core';
import { Observable, Subject, catchError, map, of, switchMap } from 'rxjs';
import { CONFLICT, iepErrorKey } from './iep.store';
import { ProgressReport, ReportContent } from './report-models';
import { ReportsApi } from './reports.api';

/** An objective that the report leaves out by now. */
const LEFT_OUT = 'iep.objectives.not_found';
const CONTENT_CHANGED = 'iep.reports.content_changed';
const NEW_VERSION_EXISTS = 'iep.reports.new_version_exists';

/** The message key of an API error on the page of a report. Its calls raise no message by themselves, so there is always one. */
function reportErrorKey(error: ApiError): string {
  if (error.code === CONFLICT) return 'iep.report.conflict';
  if (error.code === LEFT_OUT) return 'iep.report.objectiveLeftOut';
  return iepErrorKey(error) ?? (error.status === 403 ? 'errors.forbidden' : 'errors.unavailable');
}

/** What the system filled in, without what the Supervisors write. */
const filledIn = ({ skills, ...content }: ReportContent): string =>
  JSON.stringify({
    ...content,
    message: null,
    skills: skills?.map((skill) => ({ ...skill, comment: undefined })),
  });

/** What a person typed and did not save. */
export interface TypedText {
  /** What it was for, as a translation key. */
  titleKey: string;
  /** The objective by name. Empty for the message. */
  about: string;
  text: string;
  /** Whether its field is still there in this report. */
  stillShown: (report: ProgressReport) => boolean;
}

/** The open progress report of the staff, and every change of it. Provided by its page. */
@Injectable()
export class ReportStore {
  private readonly api = inject(ReportsApi);
  private readonly notifications = inject(NotificationService);

  readonly report = signal<ProgressReport | null>(null);
  readonly loading = signal(true);
  /** Why there is no report to show, or why it can no longer be changed. */
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  /** What a Draft says became something else since it was first shown here. */
  readonly numbersChanged = signal(false);

  /** Texts whose field is gone from the page: they are there to copy, until the person puts them away. */
  readonly notSaved = signal<readonly TypedText[]>([]);
  /** Set by the page: all that is typed on it now. */
  typed: () => readonly TypedText[] = () => [];

  private readonly opened = new Subject<string>();
  private id = '';

  constructor() {
    this.opened
      .pipe(
        switchMap((id) =>
          this.api.report(id).pipe(
            map((report) => ({ report, error: null })),
            catchError((e: ApiError) => of({ report: null, error: reportErrorKey(e) })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ report, error }) => {
        this.loading.set(false);
        this.report.set(report);
        this.error.set(error);
      });
  }

  open(id: string): void {
    this.id = id;
    this.report.set(null);
    this.error.set(null);
    this.numbersChanged.set(false);
    this.notSaved.set([]);
    this.loading.set(true);
    this.opened.next(id);
  }

  retry(): void {
    this.open(this.id);
  }

  /**
   * Sends a change with the version of the report, and takes the answer. One change at a time. When the API refuses because the page
   * is out of date, the report is read again, and what is typed stays.
   */
  save(
    send: (report: ProgressReport) => Observable<ProgressReport>,
    then: {
      done?: () => void;
      refused: (messageKey: string | null) => void;
      /** Tells of the report that was read again whether the form still stands. The message goes on top of the page when not. */
      stillShown: (report: ProgressReport) => boolean;
      saidKey: string;
    },
  ): void {
    const report = this.report();
    if (!report || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    send(report).subscribe({
      next: (saved) => {
        this.busy.set(false);
        if (report.id !== this.id) return;
        this.take(saved);
        this.notifications.success(then.saidKey);
        then.done?.();
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (report.id !== this.id) return;
        const key = reportErrorKey(e);
        // The notice about the new numbers says it all.
        then.refused(e.code === CONTENT_CHANGED ? null : key);
        if (e.code === CONTENT_CHANGED) this.readAgain(null, then.stillShown, true);
        else if (e.code === CONFLICT || e.code.startsWith('iep.')) {
          this.readAgain(key, then.stillShown);
        }
      },
    });
  }

  /**
   * Makes the Draft of an updated version, and gives its id. When somebody made it meanwhile, that is the one to go on with. When it
   * can no longer be made, the page says why.
   */
  makeNewVersion(made: (draftId: string) => void): void {
    const id = this.id;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.newVersion(id).subscribe({
      next: (draft) => {
        this.busy.set(false);
        if (id !== this.id) return;
        this.notifications.success('iep.report.newVersion.done');
        made(draft.id);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (id !== this.id) return;
        const draftId = e.args?.['draftId'];
        if (e.code === NEW_VERSION_EXISTS && typeof draftId === 'string') {
          this.notifications.info('iep.report.newVersion.exists');
          made(draftId);
          return;
        }
        this.error.set(reportErrorKey(e));
        if (e.code.startsWith('iep.')) this.readAgain(reportErrorKey(e), () => false);
      },
    });
  }

  private readAgain(
    message: string | null,
    stillShown: (report: ProgressReport) => boolean,
    isChanged = false,
  ): void {
    const id = this.id;
    this.api.report(id).subscribe({
      next: (report) => {
        if (id !== this.id) return;
        this.take(report);
        if (isChanged && report.status === 'Draft') this.numbersChanged.set(true);
        if (message && !stillShown(report)) this.error.set(message);
      },
      error: (e: ApiError) => {
        if (id !== this.id) return;
        if (e.status === 404 || e.status === 403) {
          this.keep(this.typed());
          this.report.set(null);
        }
        this.error.set(reportErrorKey(e));
      },
    });
  }

  /** Any answer can have other numbers than the page: those of a Draft are worked out anew each time. */
  private take(next: ProgressReport): void {
    const before = this.report();
    if (next.status !== 'Draft') this.numbersChanged.set(false);
    else if (before && filledIn(before.content) !== filledIn(next.content)) {
      this.numbersChanged.set(true);
    }
    this.keep(this.typed().filter((typed) => !typed.stillShown(next)));
    this.report.set(next);
  }

  /** For texts whose field goes. */
  keep(gone: readonly TypedText[]): void {
    if (gone.length) this.notSaved.update((texts) => [...texts, ...gone]);
  }
}
