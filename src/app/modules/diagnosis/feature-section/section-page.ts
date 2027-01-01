import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { ApiError, EffectiveSettingsService, NavBadgesService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Tag,
  clearApiErrors,
  todayIn,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  named,
} from '@shared';
import { EMPTY, Subject, catchError, filter, map, merge, switchMap } from 'rxjs';
import { ParentAnswer } from '../data-access/parent-item-models';
import { ParentItemsApi } from '../data-access/parent-items.api';
import { SectionDetails, SectionItem } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import {
  DX_STYLES,
  DialogResult,
  DxNamePipe,
  DxStudentLinePipe,
  diagnosisErrorKey,
  isOutdated,
  diagnosisAbove,
} from '../ui/diagnosis-ui';
import { focusFirstInvalid } from '../ui/item-forms';
import { NoteFields, NoteText } from '../ui/note-fields';
import { ReasonDialog, reasonDialog } from '../ui/reason-dialog';
import { SectionStateTag } from '../ui/section-ui';
import { OutsideReportCard } from './outside-report-card';
import { clearProposals, proposalsForm, showProposals } from './proposals-form';
import { openReassign } from './reassign-section-dialog';
import { refuseSection, sectionForm, sectionInput, showOnForm } from './section-form';
import { SectionItems } from './section-items';
import { SectionProposals } from './section-proposals';
import { SectionTools } from './section-tools';
import { SignSectionData, SignSectionDialog } from './sign-section-dialog';

const TEXTS = ['observations', 'strengths', 'needs'] as const;

/**
 * A diagnosis section. Whoever may fill it has one form with one save button, and signs it here; every other reader of
 * the student's diagnosis sees the same page without the form. What was typed is never dropped by an answer of the API.
 */
@Component({
  selector: 'app-section-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    DxStudentLinePipe,
    FormField,
    LoadFailed,
    NoteFields,
    NoteText,
    OutsideReportCard,
    SectionItems,
    SectionProposals,
    SectionStateTag,
    SectionTools,
    Tag,
    MatFormField,
    MatInput,
    MatButton,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="
        section()
          ? ('diagnosis.sections.one' | transloco) +
            ' · ' +
            named(section()!.discipline | localName)
          : ('diagnosis.sections.one' | transloco)
      "
      [subtitle]="section()?.student | dxStudentLine"
      [above]="above()"
    >
      <div actions>
        @if (section()?.canAssign) {
          <button matButton="outlined" type="button" [appWaits]="busy()" (click)="reassign()">
            {{ 'diagnosis.sections.give.reassign' | transloco }}
          </button>
        }
        @if (section()?.canReturn) {
          <button matButton="outlined" type="button" [appWaits]="busy()" (click)="giveBack()">
            {{ 'diagnosis.sections.return.action' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (gone().length) {
      <div class="alert alert-warning gone" role="alert">
        <div>
          {{ 'diagnosis.sections.notKept' | transloco }}
          <ul>
            @for (i of gone(); track i.id) {
              <li>
                <bdi>{{ i | localName }}</bdi>
              </li>
            }
          </ul>
        </div>
      </div>
    }
    @if (section(); as s) {
      @if (stranded()) {
        <p class="alert alert-warning">
          <span>
            {{ 'diagnosis.sections.stranded' | transloco }}
            <button type="button" class="link-button" (click)="show(s)">
              {{ 'diagnosis.sections.showLatest' | transloco }}
            </button>
          </span>
        </p>
      }
      @if (s.diagnosisState === 'Approved') {
        <p class="alert alert-success state-note">
          {{ 'diagnosis.educational.approvedNote' | transloco }}
        </p>
      } @else if (s.diagnosisState === 'Cancelled') {
        <p class="alert alert-warning state-note">
          {{ 'diagnosis.educational.cancelledNote' | transloco }}
        </p>
      }
      @if (s.state === 'Returned') {
        <div class="alert alert-warning returned">
          <div>
            <strong>{{ 'diagnosis.sections.return.by' | transloco }}</strong>&ngsp;<bdi>{{
              s.returnedBy | dxName
            }}</bdi>
            ·
            <bdi>{{ s.returnedAt | appDate: 'datetime' }}</bdi>
            <p class="text" dir="auto">{{ s.returnReason }}</p>
          </div>
        </div>
      }
      <section class="card">
        <dl class="fields">
          <dt>{{ 'diagnosis.student.title' | transloco }}</dt>
          <dd>
            <a [routerLink]="['/diagnosis/students', s.student.id]"
              ><bdi>{{ s.student | dxName }}</bdi></a
            >
          </dd>
          <dt>{{ 'diagnosis.educational.title' | transloco }}</dt>
          <dd>
            <a [routerLink]="['/diagnosis/educational-diagnoses', s.educationalDiagnosisId]">{{
              'diagnosis.referrals.openDiagnosis' | transloco
            }}</a>
          </dd>
          <dt>{{ 'diagnosis.sections.state' | transloco }}</dt>
          <dd class="tags">
            <app-section-state [state]="s.state" />
            @if (s.isHiddenFromGuardian) {
              <app-tag>{{ 'diagnosis.visibility.hidden.section' | transloco }}</app-tag>
            }
          </dd>
          <dt>{{ 'diagnosis.sections.filledBy' | transloco }}</dt>
          <dd>
            @if (s.assignee) {
              <bdi>{{ s.assignee | dxName }}</bdi>&ngsp;
              @if (s.needsReassign) {
                <app-tag tone="waiting">{{
                  'diagnosis.sections.needsReassign' | transloco
                }}</app-tag>
              }
            } @else {
              {{ 'diagnosis.sections.supervisors' | transloco }}
            }
          </dd>
          @if (s.signedAt) {
            <dt>{{ 'diagnosis.sections.signedBy' | transloco }}</dt>
            <dd>
              <bdi>{{ s.signedBy | dxName }}</bdi> ·
              <bdi>{{ s.signedAt | appDate: 'datetime' }}</bdi>
            </dd>
          }
        </dl>
      </section>
      @if (s.outsideReport || s.canCompleteFromOutsideReport) {
        <app-outside-report-card
          class="block"
          [section]="s"
          [busy]="busy()"
          (changed)="adopt($event)"
          (outdated)="outdated($event)"
        />
      }

      @if (s.state === 'Signed') {
        <app-section-proposals class="block" [section]="s" />
      }
      @if (editing()) {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <app-section-tools
            class="block"
            [section]="s"
            [form]="form.controls.tools"
            [today]="today"
          />
          <app-section-items
            class="block"
            [section]="s"
            [answers]="form.controls.answers"
            [parentAnswers]="parentAnswers()"
            [(busy)]="busy"
            (changed)="adopt($event)"
            (outdated)="outdated($event)"
          />
          <section class="card block">
            <h2 class="card-title">{{ 'diagnosis.sections.summary' | transloco }}</h2>
            <div class="texts">
              @for (t of texts; track t) {
                <app-form-field
                  [label]="'diagnosis.sections.' + t | transloco"
                  [for]="'section-' + t"
                  [control]="form.controls[t]"
                >
                  <mat-form-field>
                    <textarea
                      matInput
                      rows="4"
                      dir="auto"
                      [id]="'section-' + t"
                      [formControlName]="t"
                    ></textarea>
                  </mat-form-field>
                </app-form-field>
              }
              <app-note-fields
                fieldId="section-note"
                [note]="form.controls.note"
                [isInternal]="form.controls.isNoteInternal"
              />
            </div>
          </section>
          @if (s.canFill) {
            <div class="bar in-reach">
              @for (e of formErrors(); track e) {
                <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
              }
              <div class="actions">
                <button matButton="outlined" type="button" [appWaits]="busy()" (click)="sign()">
                  {{ 'diagnosis.sections.sign.action' | transloco }}
                </button>
                <button matButton="filled" type="submit" [appWaits]="busy()">
                  {{ 'common.save' | transloco }}
                </button>
              </div>
            </div>
          }
        </form>
      } @else {
        <app-section-tools class="block" [section]="s" [form]="null" [today]="today" />
        <app-section-items
          class="block"
          [section]="s"
          [answers]="null"
          [parentAnswers]="parentAnswers()"
          [busy]="busy()"
        />
        <section class="card block">
          <h2 class="card-title">{{ 'diagnosis.sections.summary' | transloco }}</h2>
          <dl class="fields">
            @for (t of texts; track t) {
              <dt>{{ 'diagnosis.sections.' + t | transloco }}</dt>
              <dd class="text" [attr.dir]="s[t] ? 'auto' : null">{{ s[t] || '—' }}</dd>
            }
            @if (s.note) {
              <dt>{{ 'diagnosis.sections.note.label' | transloco }}</dt>
              <dd><app-note-text [note]="s.note" [isInternal]="s.isNoteInternal" /></dd>
            }
          </dl>
        </section>
      }
    } @else if (loading()) {
      <app-skeleton kind="form" />
    } @else if (!error()) {
      <app-load-failed (retry)="again.next(null)" />
    }
  `,
  styles: [
    DX_STYLES,
    `
      .block {
        display: block;
        margin-block-start: 16px;
      }
      .state-note {
        margin-block-start: 0;
      }
      .tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
      }
      .returned p {
        margin-block-start: 4px;
        font-weight: 400;
      }
      .texts {
        display: grid;
        gap: 16px;
      }
      .texts mat-form-field {
        inline-size: 100%;
      }
      /* The form is long: the save stays in sight. */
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
        justify-content: flex-end;
        gap: 8px;
      }
    `,
  ],
})
export class SectionPage implements HasUnsavedChanges {
  protected readonly named = named;
  private readonly api = inject(SectionsApi);
  private readonly parentItems = inject(ParentItemsApi);
  private readonly badges = inject(NavBadgesService);
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly notifications = inject(NotificationService);
  private readonly settings = inject(EffectiveSettingsService);

  readonly id = input.required<string>();
  private readonly items = viewChild(SectionItems);
  protected readonly texts = TEXTS;
  protected readonly section = signal<SectionDetails | null>(null);
  protected readonly above = diagnosisAbove(() => this.section()?.student);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  /** Why the page is as it is now. */
  protected readonly error = signal<string | null>(null);
  /** Why the form was not saved. */
  protected readonly formErrors = signal<string[]>([]);
  /** The user can no longer save, and has unsaved text on the form: it stays until they let it go. */
  protected readonly stranded = signal(false);
  /** The items that someone else took off the section, with an answer that was typed here and not saved. */
  protected readonly gone = signal<SectionItem[]>([]);
  protected readonly editing = computed(() => this.section()?.canFill || this.stranded());
  /** Loads the section again. The value is the message to keep on the page: why it was out of date. */
  protected readonly again = new Subject<string | null>();

  /** What the guardian answered to the items of the diagnosis, to show beside the staff's answers. */
  protected readonly parentAnswers = toSignal(
    toObservable(computed(() => this.section()?.educationalDiagnosisId)).pipe(
      filter((id) => id !== undefined),
      switchMap((id) => this.parentItems.answers(id)),
    ),
    { initialValue: new Map<string, ParentAnswer>() as ReadonlyMap<string, ParentAnswer> },
  );

  protected readonly today = () => todayIn(this.settings.timeZone());
  protected readonly form = sectionForm();
  /** What was chosen in the review and is not signed yet. */
  private readonly proposals = proposalsForm();

  constructor() {
    merge(toObservable(this.id).pipe(map(() => null)), this.again)
      .pipe(
        switchMap((message) => {
          const id = this.id();
          if (this.section()?.id !== id) {
            this.section.set(null);
            this.stranded.set(false);
            this.gone.set([]);
            this.form.markAsPristine();
            clearProposals(this.proposals);
          }
          this.error.set(message);
          this.loading.set(true);
          return this.api.section(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              // What was typed stays when only the connection failed.
              if (e.code.startsWith('diagnosis.') || !this.section()) {
                this.section.set(null);
                this.error.set(diagnosisErrorKey(e));
              }
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((section) => {
        this.loading.set(false);
        this.adopt(section, { keepError: true });
      });
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    const section = this.section();
    return !!section && (this.form.dirty || (section.canFill && this.proposals.dirty));
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  /** Saves the whole form. `then` runs with the saved section. */
  protected save(then?: (section: SectionDetails) => void): void {
    const section = this.section();
    if (!section || this.busy()) return;
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.formErrors.set(this.form.invalid ? ['validation.failed'] : []);
    if (this.form.invalid) {
      this.showInvalid();
      return;
    }
    const input = sectionInput(this.form, section.items);
    const sent = JSON.stringify(input);
    this.busy.set(true);
    this.api.save(section, input).subscribe({
      next: (saved) => {
        this.busy.set(false);
        if (saved.id !== this.id()) return;
        this.notifications.success('diagnosis.saved');
        // Something typed while the request ran is not saved yet.
        if (JSON.stringify(sectionInput(this.form, section.items)) !== sent) {
          this.adopt(saved);
          return;
        }
        this.show(saved);
        then?.(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (section.id !== this.id()) return;
        if (isOutdated(e)) {
          this.outdated(e);
        } else if (e.code === 'validation.failed') {
          this.formErrors.set([...new Set([e.code, ...refuseSection(this.form, e, input)])]);
          this.showInvalid();
        } else {
          const key = diagnosisErrorKey(e);
          this.formErrors.set(key ? [key] : []);
        }
      },
    });
  }

  /** Leads to the first field with an error: it can be far from the save button, or folded away. */
  private showInvalid(): void {
    this.items()?.unfoldErrors();
    focusFirstInvalid(this.host, this.injector);
  }

  /** Only a saved section can be signed, so unsaved changes are saved first. */
  protected sign(): void {
    const section = this.section();
    if (!section || this.busy()) return;
    if (this.form.dirty) this.save((saved) => this.confirmSign(saved));
    else this.confirmSign(section);
  }

  private confirmSign(section: SectionDetails): void {
    showProposals(this.proposals, section);
    this.dialog
      .open<SignSectionDialog, SignSectionData, DialogResult<SectionDetails>>(SignSectionDialog, {
        width: '48rem',
        maxWidth: 'calc(100vw - 32px)',
        disableClose: true,
        data: { section, proposals: this.proposals },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated(result.error);
          return;
        }
        clearProposals(this.proposals);
        this.show(result.done);
        this.notifications.success('diagnosis.sections.sign.done');
        // The menu counts the sections that wait for the user.
        this.badges.refresh(true);
      });
  }

  protected giveBack(): void {
    const section = this.section();
    if (!section) return;
    this.dialog
      .open<ReasonDialog<SectionDetails>, unknown, DialogResult<SectionDetails>>(
        ReasonDialog,
        reasonDialog({
          titleKey: 'diagnosis.sections.return.title',
          introKey: 'diagnosis.sections.return.intro',
          labelKey: 'diagnosis.sections.returnReason',
          actionKey: 'diagnosis.sections.return.action',
          required: true,
          send: (reason) => this.api.returnSection(section, reason!),
        }),
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated(result.error);
          return;
        }
        this.show(result.done);
        this.notifications.success('diagnosis.sections.return.done');
      });
  }

  protected reassign(): void {
    const section = this.section();
    if (!section) return;
    openReassign(this.dialog, {
      sectionId: section.id,
      diagnosisId: section.educationalDiagnosisId,
    }).subscribe((result) => {
      if ('error' in result) {
        this.outdated(result.error);
        return;
      }
      this.adopt(result.done);
      this.notifications.success('diagnosis.sections.give.done');
      this.badges.refresh(true);
    });
  }

  /** Shows the section as it is now, and drops what was typed. */
  protected show(section: SectionDetails): void {
    showOnForm(this.form, section, this.today, { keepTyped: false });
    this.stranded.set(false);
    this.gone.set([]);
    this.error.set(null);
    this.formErrors.set([]);
    this.section.set(section);
  }

  /** Takes a newer version of the section, and keeps what was typed and not saved. */
  protected adopt(section: SectionDetails, { keepError = false } = {}): void {
    if (section.id !== this.id()) return;
    this.gone.set(keepError ? this.answeredAndGone(section) : []);
    showOnForm(this.form, section, this.today, { keepTyped: true });
    this.stranded.set(!section.canFill && this.form.dirty);
    if (!keepError) this.error.set(null);
    this.section.set(section);
  }

  private answeredAndGone({ id, items }: SectionDetails): SectionItem[] {
    const before = this.section();
    if (before?.id !== id) return [];
    const { controls } = this.form.controls.answers;
    const ids = new Set(items.map((i) => i.id));
    return before.items.filter((i) => !ids.has(i.id) && controls[i.id]?.dirty);
  }

  /** Someone else acted first, or the user may no longer do this: says so and loads the section again. */
  protected outdated(error: ApiError): void {
    this.formErrors.set([]);
    this.again.next(
      error.code === 'common.concurrency_conflict' && this.hasUnsavedChanges()
        ? this.form.dirty
          ? 'diagnosis.sections.conflict'
          : 'diagnosis.sections.sign.conflict'
        : diagnosisErrorKey(error),
    );
  }
}
