import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  Loaded,
  LoadFailed,
  SectionTitle,
  Tag,
  guardianNames,
  listText,
  Sentence,
} from '@shared';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { addDays, monthsBefore } from '../data-access/days';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { ProgressReport, ProgressReportSummary } from '../data-access/report-models';
import { ReportsApi } from '../data-access/reports.api';
import { IepReportTitlePipe } from '../ui/report-title';
import { REPORT_TONES } from '../ui/report-tones';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe, isolated } from '../ui/iep-ui';
import { DayField, schoolDay, schoolToday } from './day-field';
import { FormInPlace } from './form-in-place';
import { FormFrame } from './section-form';

/** How long a new report is, unless the Supervisor chooses other days. */
const MONTHS = 3;

interface ListedReport extends ProgressReportSummary {
  /** Of a published one: null when it could not be read. */
  openings: ProgressReport['openings'] | null;
}

/** The progress reports of an IEP that was activated, the newest first, and the form that makes one. */
@Component({
  selector: 'app-reports-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    DayField,
    FormFrame,
    IepIsolatedPipe,
    IepPersonPipe,
    IepReportTitlePipe,
    LoadFailed,
    MatButton,
    RouterLink,
    Tag,
    TranslocoPipe,
    SectionTitle,
    Sentence,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2
          #heading
          class="card-title"
          tabindex="-1"
          [appSectionTitle]="'iep.reports.title' | transloco"
        >
          {{ 'iep.reports.title' | transloco }}
        </h2>
        @if (canCreate() && !place.opened()) {
          <button matButton="outlined" type="button" (click)="open()">
            {{ 'iep.reports.create' | transloco }}
          </button>
        }
      </div>
      @if (creates()) {
        <app-form-frame
          class="form"
          sendKey="iep.reports.create"
          [error]="error()"
          (sent)="create()"
          (closed)="close()"
        >
          @if (requestId(); as id) {
            <p>
              {{ 'iep.reports.request.made' | transloco }}
              <a [routerLink]="['/conversations', id]">{{
                'iep.reports.request.open' | transloco
              }}</a>
            </p>
          }
          <p class="muted">{{ 'iep.reports.createHint' | transloco }}</p>
          <app-day-field
            [label]="'iep.reports.firstDay' | transloco"
            inputId="report-first-day"
            [control]="form.controls.firstDay"
            [min]="iep().startDate"
            [max]="last()"
          />
          <app-day-field
            [label]="'iep.reports.lastDay' | transloco"
            inputId="report-last-day"
            [control]="form.controls.lastDay"
            [min]="iep().startDate"
            [max]="last()"
          />
        </app-form-frame>
      }
      @if (reports.value(); as list) {
        <ul>
          @for (r of list; track r.id) {
            <li>
              <div class="line">
                <a [routerLink]="['/iep/reports', r.id]"
                  ><app-sentence [text]="r | iepReportTitle"
                /></a>
                <app-tag [tone]="tones[r.status]">{{
                  'iep.report.statuses.' + r.status | transloco
                }}</app-tag>
                @if (r.iepReopenedOn && r.status === 'Published') {
                  <app-tag>{{ 'iep.reports.olderVersion' | transloco }}</app-tag>
                }
                @if (r.dataChanged) {
                  <app-tag tone="waiting">{{ 'iep.report.dataChanged.title' | transloco }}</app-tag>
                }
              </div>
              <div class="muted">
                @if (r.versionNumber > 1) {
                  {{ 'iep.reports.version' | transloco: { n: r.versionNumber } }} ·
                }
                <app-sentence
                  [key]="r.created.by ? 'iep.reports.madeBy' : 'iep.reports.preparedOn'"
                  [params]="{
                    name: (r.created.by | iepPerson | iepIsolated),
                    on: (r.created.at | appDate | iepIsolated),
                  }"
                />&ngsp;
                @if (r.publishedAt) {
                  ·
                  {{
                    'iep.reports.publishedOn'
                      | transloco: { on: (r.publishedAt | appDate | iepIsolated) }
                  }}
                }
                @if (r.discardedAt) {
                  ·
                  {{
                    'iep.reports.discardedOn'
                      | transloco: { on: (r.discardedAt | appDate | iepIsolated) }
                  }}
                }
                @if (r.replacedAt) {
                  ·
                  {{
                    'iep.reports.replacedOn'
                      | transloco: { on: (r.replacedAt | appDate | iepIsolated) }
                  }}
                }
                @if (r.withdrawnAt) {
                  ·
                  {{
                    'iep.reports.withdrawnOn'
                      | transloco: { on: (r.withdrawnAt | appDate | iepIsolated) }
                  }}
                }
              </div>
              @if (r.openings; as openings) {
                <div class="muted openings">
                  @if (openings.length) {
                    <app-sentence
                      key="iep.reports.openedBy"
                      [params]="{ names: namesIn(openings) }"
                    />
                  } @else {
                    {{ 'iep.report.notOpened' | transloco }}
                  }
                </div>
              }
            </li>
          }
        </ul>
        @if (!list.length) {
          <p class="muted">{{ 'iep.reports.empty' | transloco }}</p>
        }
      } @else if (reports.failed()) {
        <app-load-failed (retry)="reports.reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      .form {
        display: block;
        margin-block-end: 16px;
      }
      .form p {
        grid-column: 1 / -1;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: grid;
        gap: 4px;
        padding-block: 12px;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
      }
      .muted {
        font-size: 13px;
      }
    `,
  ],
})
export class ReportsCard implements HasUnsavedChanges {
  private readonly api = inject(ReportsApi);
  private readonly guardianName = guardianNames();
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly store = inject(IepStore);
  private readonly today = schoolToday();
  private readonly dayOf = schoolDay();

  /** It was activated. */
  readonly iep = input.required<Iep>();
  private readonly iepId = computed(() => this.iep().id);

  protected readonly tones = REPORT_TONES;
  /** The list does not say who opened a report, so each published one is read. */
  protected readonly reports = Loaded.following<ListedReport[]>(() =>
    this.api
      .ofIep(this.iepId())
      .pipe(
        switchMap((list) =>
          list.length ? forkJoin(list.map((report) => this.withOpenings(report))) : of([]),
        ),
      ),
  );

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly place = new FormInPlace<'create'>(() => this.heading().nativeElement.focus());
  /** A Supervisor, also once the IEP ended: they are who changes what the guardian sees. */
  protected readonly canCreate = computed(() => {
    const { status, guardianView } = this.iep();
    return (status === 'Active' || status === 'Completed') && !!guardianView?.canChange;
  });
  protected readonly creates = computed(() => this.canCreate() && !!this.place.opened());
  protected readonly error = signal<string | null>(null);
  /** `?reportRequest=`: the report request of a guardian that the Supervisor comes from, until they close the form. */
  private readonly asked = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('reportRequest'))),
    { requireSync: true },
  );
  protected readonly requestId = linkedSignal(() => this.asked());

  /** The last day that a report can have: today, unless the IEP was over before. */
  protected readonly last = computed(() => {
    const { endDate, ended, settings } = this.iep();
    const days = [this.today()];
    if (endDate) days.push(addDays(endDate, settings.graceDays));
    if (ended) days.push(this.dayOf(ended.at));
    return days.sort()[0];
  });

  protected readonly form = new FormGroup({
    firstDay: new FormControl('', { nonNullable: true, validators: Validators.required }),
    lastDay: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  constructor() {
    effect(() => {
      this.iepId();
      untracked(() => this.form.reset());
    });
    effect(() => {
      if (this.requestId() && this.canCreate()) untracked(() => this.open());
    });
  }

  hasUnsavedChanges(): boolean {
    return this.creates() && this.form.dirty;
  }

  /** The last three months, as far as the IEP goes back. */
  protected open(): void {
    const last = this.last();
    const [start, months] = [this.iep().startDate ?? last, monthsBefore(last, MONTHS)];
    this.form.reset({ firstDay: months > start ? months : start, lastDay: last });
    this.error.set(null);
    this.place.open('create');
  }

  protected close(): void {
    this.requestId.set(null);
    this.form.reset();
    this.error.set(null);
    this.place.close();
  }

  protected create(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const period = this.form.getRawValue();
    if (period.lastDay < period.firstDay) {
      this.error.set('iep.reports.lastBeforeFirst');
      return;
    }
    this.error.set(null);
    const reportRequestId = this.requestId();
    const values = reportRequestId ? { ...period, reportRequestId } : period;
    this.store.step((iep) => this.api.create(iep.id, values), {
      saidKey: 'iep.reports.created',
      done: (report) => {
        // Nothing is left to lose here.
        this.form.reset();
        void this.router.navigate(['/iep/reports', report.id]);
      },
      refused: (key) => this.error.set(key),
      stillShown: () => this.canCreate(),
    });
  }

  protected namesIn(openings: ProgressReport['openings']): string {
    return listText(
      openings.map(({ guardian }) => isolated(this.guardianName(guardian))),
      this.language.code(),
    );
  }

  private withOpenings(report: ProgressReportSummary) {
    if (report.status !== 'Published') return of({ ...report, openings: null });
    return this.api.report(report.id).pipe(
      map(({ openings }) => ({ ...report, openings })),
      catchError(() => of({ ...report, openings: null })),
    );
  }
}
