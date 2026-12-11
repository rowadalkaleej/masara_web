import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, PageHeader, Tag } from '@shared';
import { catchError, of } from 'rxjs';
import {
  Answer,
  AnswerInput,
  BankItem,
  CareTeamCandidate,
  DECISIONS,
  Decision,
  DecisionInput,
  EvaluationDetails,
  EvaluationItem,
  EvaluationSection,
  MetricOptions,
  ParentVisibility,
  RATING_MAX,
  RESULT_STATES,
  ScoreSummary,
  VISIBILITIES,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { MetricBankDialog } from '../feature-definitions/metrics-editor';
import {
  DIALOG,
  DX_STYLES,
  DxPairPipe,
  DxStatusTag,
  DxTextPipe,
  ReasonDialog,
  RatingPicker,
  ReasonDialogData,
  WIDE_DIALOG,
  diagnosisErrorKey,
  scoreText,
} from '../ui/diagnosis-ui';

/** A blank staff answer. */
export function emptyAnswer(): Answer {
  return { resultState: null, score: null, number: null, note: null };
}

/** Whether an answer has anything in it (a score, a number, a not-assessed state or a note). */
export function answered(a: Answer | null | undefined): boolean {
  return (
    !!a &&
    (a.score !== null ||
      a.number !== null ||
      (a.resultState !== null && a.resultState !== 'Scored') ||
      !!a.note?.trim())
  );
}

/**
 * The default decision on a weak point (W6): a required metric goes to the IEP, an optional one is monitored. The
 * supervisor may change it.
 */
export function defaultDecision(item: EvaluationItem): Decision {
  return item.decision ?? (item.required ? 'AddToIep' : 'Monitor');
}

interface DecisionDraft {
  decision: Decision;
  priority: number | null;
  note: string | null;
}

/**
 * An evaluation (W5, W6, revision 2): averages per domain and the weak-point line (the approver may move it until
 * approval); sections by discipline with assignee and progress; items under skill areas scored 0–10 with
 * `RatingPicker`, or a number in the item's unit; strengths and weaknesses; save, submit and return. Once every
 * section is submitted the supervisor decides the weak points (Add to IEP / Monitor / No action), sets what parents
 * see, and approves.
 */
@Component({
  selector: 'app-dx-evaluation-workspace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    Tag,
    DxStatusTag,
    DxPairPipe,
    DxTextPipe,
    RatingPicker,
    MatButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
  ],
  templateUrl: './evaluation-workspace.html',
  styles: [
    DX_STYLES,
    `
      .sections tr.on td {
        background: var(--color-info-soft);
      }
      .heading {
        margin: 20px 0 8px;
        font-size: 15px;
        color: var(--color-primary-ink);
      }
      .item {
        display: grid;
        grid-template-columns: minmax(14rem, 1fr) minmax(16rem, 2fr);
        gap: 8px 16px;
        padding-block: 10px;
        border-block-end: 1px solid var(--color-border);
      }
      .item .meta {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .item .answer {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .item .answer .row mat-form-field {
        inline-size: 11rem;
      }
      .item .note {
        inline-size: 100%;
      }
      .weak {
        border-inline-start: 3px solid var(--color-warning);
        padding-inline-start: 8px;
      }
      @media (max-width: 720px) {
        .item {
          grid-template-columns: 1fr;
        }
      }
      table.dx td mat-form-field {
        inline-size: 100%;
        min-inline-size: 8rem;
      }
      .summary {
        inline-size: 100%;
      }
      mat-form-field.line {
        inline-size: 6rem;
      }
    `,
  ],
})
export class EvaluationWorkspace {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly language = inject(LanguageService);

  /** Route parameter. */
  readonly id = input.required<string>();

  protected readonly resultStates = RESULT_STATES;
  protected readonly decisions = DECISIONS;
  protected readonly visibilities = VISIBILITIES;
  /** The weak-point line is a number from 1 to 10. */
  protected readonly lineChoices = Array.from({ length: RATING_MAX }, (_, i) => i + 1);
  protected readonly evaluation = signal<EvaluationDetails | null>(null);
  protected readonly sectionId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isAr = computed(() => this.language.code() === 'ar');

  /** Staff answers being edited, by item id. */
  protected answers = new Map<string, Answer>();
  protected strengths = '';
  protected weaknesses = '';
  /** Decisions being edited, by item id. */
  protected drafts = new Map<string, DecisionDraft>();
  protected summary = '';
  protected visibility: ParentVisibility = 'Summary';
  protected readonly candidates = signal<CareTeamCandidate[]>([]);

  /** The metric bank's domains, loaded the first time items are added (only managers add). */
  private options: MetricOptions | null = null;

  protected readonly section = computed(
    () => this.evaluation()?.sections.find((s) => s.id === this.sectionId()) ?? null,
  );
  protected readonly sectionGroups = computed(() => {
    const e = this.evaluation();
    const s = this.section();
    if (!e || !s) return [];
    const groups: { headingId: string; first: EvaluationItem; items: EvaluationItem[] }[] = [];
    for (const item of e.items.filter((i) => i.sectionId === s.id)) {
      let g = groups.find((x) => x.headingId === item.headingId);
      if (!g) {
        g = { headingId: item.headingId, first: item, items: [] };
        groups.push(g);
      }
      g.items.push(item);
    }
    return groups;
  });
  protected readonly weakItems = computed(() =>
    (this.evaluation()?.items ?? []).filter((i) => i.isWeak),
  );
  protected readonly editable = computed(() => {
    const e = this.evaluation();
    const s = this.section();
    return !!e && !!s && e.status === 'InProgress' && s.canFill && s.status !== 'Submitted';
  });
  protected readonly lineEditable = computed(() => {
    const e = this.evaluation();
    return !!e && e.canApprove && (e.status === 'InProgress' || e.status === 'Submitted');
  });
  protected readonly deciding = computed(() => {
    const e = this.evaluation();
    return !!e && e.status === 'Submitted' && e.canApprove;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private load(id: string): void {
    this.api.evaluation(id).subscribe({
      next: (e) => this.apply(e),
      error: (e: ApiError) =>
        this.error.set(diagnosisErrorKey(e) ?? 'diagnosis.errors.evaluations_not_found'),
    });
  }

  private apply(e: EvaluationDetails): void {
    this.evaluation.set(e);
    this.error.set(null);
    const current = e.sections.find((s) => s.id === this.sectionId());
    const first = current ?? e.sections.find((s) => s.canFill) ?? e.sections[0] ?? null;
    this.openSection(first);
    this.drafts = new Map(
      e.items
        .filter((i) => i.isWeak)
        .map((i) => [
          i.id,
          { decision: defaultDecision(i), priority: i.priority, note: i.decisionNote },
        ]),
    );
    this.summary = e.summary ?? '';
    this.visibility =
      e.parentVisibility === 'None' && e.status !== 'Approved' ? 'Summary' : e.parentVisibility;
    if (e.canManage && !this.candidates().length) {
      this.api.careTeamCandidates(e.studentId, '').subscribe({
        next: (c) => this.candidates.set(c),
        error: () => this.candidates.set([]),
      });
    }
  }

  protected openSection(s: EvaluationSection | null): void {
    this.sectionId.set(s?.id ?? null);
    const items = (this.evaluation()?.items ?? []).filter((i) => i.sectionId === s?.id);
    this.answers = new Map(items.map((i) => [i.id, { ...(i.staff ?? emptyAnswer()) }]));
    this.strengths = s?.strengths ?? '';
    this.weaknesses = s?.weaknesses ?? '';
  }

  protected answer(item: EvaluationItem): Answer {
    let a = this.answers.get(item.id);
    if (!a) {
      a = emptyAnswer();
      this.answers.set(item.id, a);
    }
    return a;
  }

  protected setScore(item: EvaluationItem, score: number | null): void {
    const a = this.answer(item);
    a.score = score;
    if (score !== null) a.resultState = 'Scored';
  }

  protected setNumber(item: EvaluationItem, value: number | null): void {
    const a = this.answer(item);
    a.number = typeof value === 'number' ? value : null;
    if (a.number !== null) a.resultState = 'Scored';
  }

  /** A score as "6 / 10 – meaning", or a number with its unit; `—` when empty. */
  protected valueText(
    item: EvaluationItem,
    score: number | null | undefined,
    number: number | null | undefined,
  ): string {
    if (item.unit) return number === null || number === undefined ? '—' : `${number} ${item.unit}`;
    if (score === null || score === undefined) return '—';
    const l = this.evaluation()?.rating.find((r) => r.value === score);
    const meaning = l ? (this.isAr() ? l.meaningAr : l.meaningEn) : '';
    return meaning ? `${score} / ${RATING_MAX} – ${meaning}` : `${score} / ${RATING_MAX}`;
  }

  protected score(s: ScoreSummary): string {
    return scoreText(s);
  }

  protected sectionScore(sectionId: string): ScoreSummary | undefined {
    return this.evaluation()?.sectionScores.find((x) => x.id === sectionId);
  }

  /** Moves this evaluation's weak-point line; weak points are worked out again. */
  protected setWeakLine(line: number): void {
    const e = this.evaluation();
    if (!e || line === e.weakBelow) return;
    this.busy.set(true);
    this.api.setEvaluationWeakBelow(e.id, line).subscribe(this.done());
  }

  protected isCandidate(userId: string): boolean {
    return this.candidates().some((c) => c.userId === userId);
  }

  protected staffNeeded(item: EvaluationItem): boolean {
    return item.respondent !== 'Parent';
  }

  private fail(e: ApiError): void {
    this.busy.set(false);
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  }

  private done(message = 'diagnosis.saved') {
    return {
      next: (e: EvaluationDetails) => {
        this.busy.set(false);
        this.notifications.success(message);
        this.apply(e);
      },
      error: (e: ApiError) => this.fail(e),
    };
  }

  // ------------------------------------------------------------ sections (W5)
  private sectionAnswers(): AnswerInput[] {
    return [...this.answers.entries()]
      .filter(([, a]) => answered(a))
      .map(([itemId, a]) => ({ itemId, ...a, note: a.note?.trim() || null }));
  }

  protected saveSection(): void {
    const e = this.evaluation();
    const s = this.section();
    if (!e || !s) return;
    this.busy.set(true);
    this.api
      .saveSection(
        e.id,
        s.id,
        this.sectionAnswers(),
        this.strengths || null,
        this.weaknesses || null,
      )
      .subscribe(this.done());
  }

  protected async submitSection(): Promise<void> {
    const e = this.evaluation();
    const s = this.section();
    if (!e || !s) return;
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.evaluations.submitTitle',
      messageKey: 'diagnosis.evaluations.submitMessage',
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .saveSection(
        e.id,
        s.id,
        this.sectionAnswers(),
        this.strengths || null,
        this.weaknesses || null,
      )
      .subscribe({
        next: () =>
          this.api
            .submitSection(e.id, s.id)
            .subscribe(this.done('diagnosis.evaluations.submitted')),
        error: (x: ApiError) => this.fail(x),
      });
  }

  protected returnSection(s: EvaluationSection): void {
    const e = this.evaluation();
    if (!e) return;
    this.dialog
      .open(ReasonDialog, {
        ...DIALOG,
        data: {
          titleKey: 'diagnosis.evaluations.returnTitle',
          required: true,
          confirmKey: 'diagnosis.evaluations.return',
        } satisfies ReasonDialogData,
      })
      .afterClosed()
      .subscribe((reason?: string) => {
        if (!reason) return;
        this.api.returnSection(e.id, s.id, reason).subscribe(this.done());
      });
  }

  protected assign(s: EvaluationSection, userId: string | null): void {
    const e = this.evaluation();
    if (!e) return;
    this.api.assign(e.id, s.id, userId).subscribe(this.done());
  }

  protected addItems(): void {
    const e = this.evaluation();
    const s = this.section();
    if (!e || !s) return;
    const options$ = this.options
      ? of(this.options)
      : this.api.metricOptions().pipe(catchError(() => of(null as MetricOptions | null)));
    options$.subscribe((options) => {
      this.options = options;
      this.dialog
        .open(MetricBankDialog, {
          ...WIDE_DIALOG,
          data: { domains: options?.domains ?? [], taken: e.items.map((i) => i.skillId) },
        })
        .afterClosed()
        .subscribe((picked?: BankItem[]) => {
          if (!picked?.length) return;
          this.addNext(e.id, picked, s);
        });
    });
  }

  /** Adds the picked skills one by one to the open section's discipline, rated 0–10. */
  private addNext(id: string, picked: BankItem[], s: EvaluationSection): void {
    const [first, ...rest] = picked;
    this.busy.set(true);
    this.api
      .addItem(id, {
        skillId: first.skillId,
        disciplineId: s.disciplineId,
        respondent: 'Staff',
      })
      .subscribe({
        next: (e) => {
          if (rest.length) this.addNext(id, rest, s);
          else this.done().next(e);
        },
        error: (x: ApiError) => this.fail(x),
      });
  }

  protected removeItem(item: EvaluationItem): void {
    const e = this.evaluation();
    if (!e) return;
    this.dialog
      .open(ReasonDialog, {
        ...DIALOG,
        data: {
          titleKey: 'diagnosis.evaluations.removeItem',
          required: false,
          confirmKey: 'common.remove',
        } satisfies ReasonDialogData,
      })
      .afterClosed()
      .subscribe((reason?: string) => {
        if (reason === undefined) return;
        this.api.removeItem(e.id, item.id, reason || null).subscribe(this.done());
      });
  }

  protected cancelEvaluation(): void {
    const e = this.evaluation();
    if (!e) return;
    this.dialog
      .open(ReasonDialog, {
        ...DIALOG,
        data: {
          titleKey: 'diagnosis.evaluations.cancelTitle',
          messageKey: 'diagnosis.evaluations.cancelMessage',
          required: false,
          confirmKey: 'diagnosis.evaluations.cancel',
        } satisfies ReasonDialogData,
      })
      .afterClosed()
      .subscribe((reason?: string) => {
        if (reason === undefined) return;
        this.api.cancel(e.id, reason || null).subscribe(this.done());
      });
  }

  // ------------------------------------------------------------ decisions (W6)
  protected draft(item: EvaluationItem): DecisionDraft {
    let d = this.drafts.get(item.id);
    if (!d) {
      d = { decision: defaultDecision(item), priority: item.priority, note: item.decisionNote };
      this.drafts.set(item.id, d);
    }
    return d;
  }

  private decisionInputs(): DecisionInput[] {
    return this.weakItems().map((i) => {
      const d = this.draft(i);
      return {
        itemId: i.id,
        decision: d.decision,
        priority: d.decision === 'AddToIep' ? d.priority : null,
        note: d.note?.trim() || null,
      };
    });
  }

  protected saveDecisions(): void {
    const e = this.evaluation();
    if (!e) return;
    this.busy.set(true);
    this.api.setDecisions(e, this.decisionInputs(), this.summary || null).subscribe(this.done());
  }

  protected async approve(): Promise<void> {
    const e = this.evaluation();
    if (!e) return;
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.evaluations.approveTitle',
      messageKey: 'diagnosis.evaluations.approveMessage',
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.setDecisions(e, this.decisionInputs(), this.summary || null).subscribe({
      next: (saved) =>
        this.api
          .approve(saved, this.visibility, this.summary || null)
          .subscribe(this.done('diagnosis.evaluations.approved')),
      error: (x: ApiError) => this.fail(x),
    });
  }
}
