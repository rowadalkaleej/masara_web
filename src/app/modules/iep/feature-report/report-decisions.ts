import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  LocalNamePipe,
  localText,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import {
  ProgressReport,
  ReportDecisions as Waiting,
  ReportFileRemoval,
  ReportMastery,
  ReportSessionChange,
  nextDraftOf,
  waitsForVersion,
} from '../data-access/report-models';
import { ReportStore } from '../data-access/report.store';
import { SessionFilesApi } from '../data-access/session-files.api';
import { RemovalText } from '../feature-session/file-removals';
import { ChangeText } from '../feature-session/session-changes';
import { IepTextPipe } from '../ui/iep-ui';
import { IepSessionNamePipe } from '../ui/session-text';

/**
 * What waits for a Supervisor on a report, each with one button that decides where it stands. The other readers of the staff see the
 * same lines without a button.
 */
@Component({
  selector: 'app-report-decisions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    ChangeText,
    IepSessionNamePipe,
    IepTextPipe,
    LocalNamePipe,
    MatButton,
    RemovalText,
    RouterLink,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let r = report();
    @let waiting = r.decisions;
    @if (waiting && (r.canDecide || count())) {
      <section class="card">
        <h2 #title class="card-title" tabindex="-1">
          {{ 'iep.report.decisions.' + (r.canDecide ? 'title' : 'waiting') | transloco }}
        </h2>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (count()) {
          <ul>
            @if (waitsForVersion()) {
              <li class="decision data-changed">
                <div class="what">
                  <h3>{{ 'iep.report.dataChanged.title' | transloco }}</h3>
                  <p>{{ 'iep.report.dataChanged.message' | transloco }}</p>
                </div>
                @if (r.canDecide) {
                  @if (draftId(); as id) {
                    <a matButton="filled" [routerLink]="['/iep/reports', id]">{{
                      'iep.report.newVersion.toDraft' | transloco
                    }}</a>
                  } @else {
                    <button
                      matButton="filled"
                      type="button"
                      [appWaits]="store.busy()"
                      (click)="updated.emit()"
                    >
                      {{ 'iep.report.newVersion.open' | transloco }}
                    </button>
                  }
                }
              </li>
            }
            @for (m of waiting.mastery; track m.objectiveId) {
              <li class="decision">
                <div class="what">
                  <h3>
                    <bdi>{{ m.performance | iepText }}</bdi>
                  </h3>
                  <p>{{ 'iep.report.decisions.ruleMet' | transloco }}</p>
                </div>
                @if (r.canDecide) {
                  <button
                    matButton="filled"
                    type="button"
                    [appWaits]="store.busy()"
                    (click)="confirmMastery(m)"
                  >
                    {{ 'iep.actions.confirm.open' | transloco }}
                    <span class="cdk-visually-hidden">{{ m.performance | iepText }}</span>
                  </button>
                }
              </li>
            }
            @for (c of waiting.sessionChanges; track c.changeId) {
              @let s = c.session;
              @let name =
                (s.service | localName) +
                ' · ' +
                ({ number: s.number, total: null } | iepSessionName);
              <li class="decision">
                <div class="what">
                  <h3>
                    <bdi>{{ name }}</bdi> · <bdi>{{ s.heldDate | appDate }}</bdi>
                  </h3>
                  <app-change-text [change]="c" />
                  <a [routerLink]="['/iep/sessions', s.id]"
                    >{{
                      'iep.report.decisions.' + (r.canDecide ? 'toSession' : 'openSession')
                        | transloco
                    }}
                    <span class="cdk-visually-hidden"
                      ><bdi>{{ name }}</bdi></span
                    ></a
                  >
                </div>
                @if (r.canDecide) {
                  <button
                    matButton="filled"
                    type="button"
                    [appWaits]="store.busy()"
                    (click)="accept(c)"
                  >
                    {{ 'iep.report.decisions.accept' | transloco }}
                    <span class="cdk-visually-hidden">{{ name }}</span>
                  </button>
                }
              </li>
            }
            @for (f of waiting.fileRemovals; track f.removalId) {
              @let s = f.session;
              @let name =
                (s.service | localName) +
                ' · ' +
                ({ number: s.number, total: null } | iepSessionName);
              <li class="decision">
                <div class="what">
                  <h3>
                    <bdi>{{ name }}</bdi> · <bdi>{{ s.heldDate ?? s.plannedDate | appDate }}</bdi>
                  </h3>
                  <p>
                    {{ 'iep.report.decisions.fileRemoval' | transloco }}
                    <bdi>{{ f.fileName }}</bdi>
                  </p>
                  <app-removal-text [removal]="f" />
                  <a [routerLink]="['/iep/sessions', s.id]"
                    >{{
                      'iep.report.decisions.' + (r.canDecide ? 'toFile' : 'openSession') | transloco
                    }}
                    <span class="cdk-visually-hidden"
                      ><bdi>{{ name }}</bdi></span
                    ></a
                  >
                </div>
                @if (r.canDecide) {
                  <button
                    matButton="filled"
                    type="button"
                    [appWaits]="store.busy()"
                    (click)="acceptRemoval(f)"
                  >
                    {{ 'iep.record.files.accept' | transloco }}
                    <span class="cdk-visually-hidden">{{ f.fileName }}, {{ name }}</span>
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <p>{{ 'iep.report.decisions.none' | transloco }}</p>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 16px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .decision {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      padding-block: 16px;
    }
    .decision:last-child {
      padding-block-end: 0;
    }
    .decision + .decision {
      border-block-start: 1px solid var(--color-border);
    }
    .what {
      display: grid;
      flex: 1 1 18rem;
      gap: 4px;
      min-inline-size: 0;
    }
    h3,
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    h3 {
      font-size: 16px;
      font-weight: 700;
    }
    .alert {
      margin-block-end: 12px;
    }
  `,
})
export class ReportDecisions {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly files = inject(SessionFilesApi);
  private readonly language = inject(LanguageService);
  protected readonly store = inject(ReportStore);

  readonly report = input.required<ProgressReport>();
  /** The Supervisor wants an updated version. */
  readonly updated = output<void>();

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  protected readonly error = signal<string | null>(null);
  protected readonly waitsForVersion = computed(() => waitsForVersion(this.report()));
  protected readonly draftId = computed(() => nextDraftOf(this.report()));
  protected readonly count = computed(() => {
    const { mastery = [], sessionChanges = [], fileRemovals = [] } = this.report().decisions ?? {};
    const lines = mastery.length + sessionChanges.length + fileRemovals.length;
    return lines + Number(this.waitsForVersion());
  });

  protected async confirmMastery({ objectiveId, performance }: ReportMastery): Promise<void> {
    const isSure = await this.confirm.ask({
      titleKey: 'iep.actions.confirm.title',
      messageKey: 'iep.actions.confirm.message',
      params: { name: localText(this.language.code(), performance) },
      acceptKey: 'iep.actions.confirm.open',
    });
    const { iepId, decisions } = this.report();
    if (!isSure || !decisions) return;
    const iep = { id: iepId, version: decisions.iepVersion };
    this.decide(
      this.api.masterObjective(iep, objectiveId, null),
      'iep.report.decisions.masteryDone',
      (now) => ({ ...now, mastery: now.mastery.filter((m) => m.objectiveId !== objectiveId) }),
    );
  }

  protected accept({ session, changeId }: ReportSessionChange): void {
    this.decide(
      this.api.acceptSessionChange(session, changeId),
      'iep.record.changes.accepted',
      (now) => ({
        ...now,
        sessionChanges: now.sessionChanges.filter((c) => c.changeId !== changeId),
      }),
    );
  }

  /** The file cannot come back, so it is asked as on the page of the session. */
  protected async acceptRemoval({
    session,
    removalId,
    fileName,
  }: ReportFileRemoval): Promise<void> {
    const isSure = await this.confirm.ask({
      titleKey: 'iep.record.files.confirmAccept.title',
      messageKey: 'iep.record.files.confirmAccept.message',
      params: { name: fileName },
      acceptKey: 'iep.record.files.accept',
      danger: true,
    });
    if (!isSure) return;
    this.decide(
      this.files.accept(session.id, removalId),
      'iep.record.files.said.removed',
      (now) => ({
        ...now,
        fileRemovals: now.fileRemovals.filter((f) => f.removalId !== removalId),
      }),
    );
  }

  /** @param without What still waits once it is decided. */
  private decide(
    decision: Observable<unknown>,
    saidKey: string,
    without: (now: Waiting) => Waiting,
  ): void {
    this.error.set(null);
    this.store.decide(decision, {
      saidKey,
      without,
      refused: (key) => this.error.set(key),
      // The line can be gone with its button, also after a refusal.
      settled: () => this.title()?.nativeElement.focus(),
    });
  }
}
