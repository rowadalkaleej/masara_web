import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  BarAction,
  ConfirmService,
  HasUnsavedChanges,
  PageHeader,
  Skeleton,
  TitleActions,
  WaitsDirective,
  focusAfterRemoval,
  TextLangDirective,
} from '@shared';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosis } from '../data-access/models';
import { ParentItemsCard } from '../feature-parent-items/parent-items-card';
import {
  DX_STYLES,
  DialogResult,
  DxNamePipe,
  diagnosisErrorKey,
  isOutdated,
  diagnosisAbove,
} from '../ui/diagnosis-ui';
import { ReasonDialog, reasonDialog } from '../ui/reason-dialog';
import { EducationalStateTag } from '../ui/section-ui';
import { ConsentCard } from './consent-card';
import { DiagnosisResultCard } from './diagnosis-result-card';
import { GuardianViewCard } from './guardian-view-card';
import { NewlyLinkedCard } from './newly-linked-card';
import { SectionsCard } from './sections-card';
import { WeakPointLineCard } from './weak-point-line-card';

/**
 * An educational diagnosis: what it is and where it came from, its result once it is approved, what a later medical
 * diagnosis links to, its sections, its weak-point line, the optional consent on file, what the guardian sees of it, and
 * whether they are told that it has started. "Yes" is final, so it is confirmed first. Whoever reads the student's
 * diagnosis sees it; only Supervisors, as the `can…` answers say, get the forms and buttons.
 */
@Component({
  selector: 'app-educational-diagnosis-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    DxNamePipe,
    ConsentCard,
    DiagnosisResultCard,
    EducationalStateTag,
    GuardianViewCard,
    ParentItemsCard,
    NewlyLinkedCard,
    SectionsCard,
    WeakPointLineCard,
    MatButton,
    Skeleton,
    TitleActions,
    WaitsDirective,
    TextLangDirective,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="'diagnosis.educational.title' | transloco"
      [subtitle]="diagnosis() ? (diagnosis()!.student | dxName) : ''"
      [above]="above()"
    >
      <app-title-actions actions [inBar]="actions()" />
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (diagnosis(); as d) {
      @if (d.state === 'Submitted') {
        <p class="alert alert-info state-note">
          {{ 'diagnosis.educational.submittedNote' | transloco }}
        </p>
      } @else if (d.state === 'Approved') {
        <p class="alert alert-success state-note">
          {{ 'diagnosis.educational.approvedNote' | transloco }}
        </p>
      } @else if (d.state === 'Cancelled') {
        <p class="alert alert-warning state-note">
          {{ 'diagnosis.educational.cancelledNote' | transloco }}
        </p>
      }
      <section class="card">
        <dl class="fields">
          <dt>{{ 'diagnosis.student.title' | transloco }}</dt>
          <dd>
            <a [routerLink]="['/diagnosis/students', d.student.id]"
              ><bdi>{{ d.student | dxName }}</bdi></a
            >
            ·
            <bdi dir="ltr">{{ d.student.studentNumber }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.educational.purpose' | transloco }}</dt>
          <dd>{{ 'diagnosis.educational.purposes.' + d.purpose | transloco }}</dd>
          <dt>{{ 'diagnosis.educational.state' | transloco }}</dt>
          <dd>
            <app-educational-state [state]="d.state" />
          </dd>
          <dt>{{ 'diagnosis.educational.startedBy' | transloco }}</dt>
          <dd>
            <bdi>{{ d.startedBy | dxName }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.educational.startedAt' | transloco }}</dt>
          <dd>
            <bdi>{{ d.startedAt | appDate: 'datetime' }}</bdi>
          </dd>
          @if (d.submittedAt) {
            <dt>{{ 'diagnosis.educational.submittedAt' | transloco }}</dt>
            <dd>
              <bdi>{{ d.submittedAt | appDate: 'datetime' }}</bdi>
            </dd>
          }
          @if (d.cancelledAt) {
            <dt>{{ 'diagnosis.educational.cancel.by' | transloco }}</dt>
            <dd>
              <bdi>{{ d.cancelledBy | dxName }}</bdi>
            </dd>
            <dt>{{ 'diagnosis.educational.cancel.at' | transloco }}</dt>
            <dd>
              <bdi>{{ d.cancelledAt | appDate: 'datetime' }}</bdi>
            </dd>
            <dt>{{ 'diagnosis.educational.cancel.reason' | transloco }}</dt>
            <dd class="text" [attr.dir]="d.cancelReason ? 'auto' : null">
              {{ d.cancelReason || '—' }}
            </dd>
          }
          @if (d.previousDiagnosisId; as previousId) {
            <dt>{{ 'diagnosis.educational.previous' | transloco }}</dt>
            <dd>
              <a [routerLink]="['/diagnosis/educational-diagnoses', previousId]">{{
                'diagnosis.educational.openPrevious' | transloco
              }}</a>
            </dd>
          }
          @if (d.referralId; as referralId) {
            <dt>{{ 'diagnosis.referrals.title' | transloco }}</dt>
            <dd>
              <a [routerLink]="['/diagnosis/referrals', referralId]">{{
                'diagnosis.educational.openReferral' | transloco
              }}</a>
            </dd>
          }
        </dl>
      </section>

      @if (d.result; as result) {
        <app-diagnosis-result-card class="block" [result]="result" />
      }

      @if (d.newlyLinked; as linked) {
        <app-newly-linked-card
          class="block"
          [diagnosis]="d"
          [linked]="linked"
          (changed)="changed($event)"
          (outdated)="outdated(d.id, $event)"
        />
      }

      <app-sections-card
        class="block"
        [diagnosis]="d"
        (changed)="changed($event)"
        (outdated)="outdated(d.id, $event)"
      />

      <app-weak-point-line-card
        class="block"
        [diagnosis]="d"
        (changed)="changed($event)"
        (outdated)="outdated(d.id, $event)"
      />

      <app-consent-card
        class="block"
        [diagnosis]="d"
        (saved)="diagnosis.set($event)"
        (outdated)="reload(d.id)"
      />

      <app-parent-items-card class="block" [diagnosis]="d" />

      <app-guardian-view-card
        class="block"
        [diagnosis]="d"
        (changed)="changed({ ...d, isHiddenFromGuardian: $event })"
        (outdated)="outdated(d.id, $event)"
      />

      <section class="card block">
        <h2
          class="card-title"
          tabindex="-1"
          data-after-removal="title"
          data-removal-list="guardian"
        >
          {{ 'diagnosis.guardian.title' | transloco }}
        </h2>
        @if (guardianError(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <p class="text">
          {{ 'diagnosis.guardian.' + guardianText(d) | transloco }}
        </p>
        @if (d.tellGuardian !== null) {
          <p class="muted chosen">
            {{ 'diagnosis.guardian.chosenBy' | transloco }}
            <bdi>{{ d.tellGuardianBy | dxName }}</bdi> ·
            <bdi>{{ d.tellGuardianAt | appDate: 'datetime' }}</bdi>
          </p>
        }
        @if (d.canEdit && d.tellGuardian !== true) {
          <div class="form-actions">
            @if (d.tellGuardian === null) {
              <button
                matButton="outlined"
                type="button"
                data-removes="guardian"
                [appWaits]="busy()"
                (click)="tell(false)"
              >
                {{ 'diagnosis.guardian.no' | transloco }}
              </button>
            }
            <button
              matButton="filled"
              type="button"
              data-removes="guardian"
              [appWaits]="busy()"
              (click)="tell(true)"
            >
              {{ 'diagnosis.guardian.yes' | transloco }}
            </button>
          </div>
        }
      </section>
    } @else if (loading()) {
      <app-skeleton kind="form" />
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
      .chosen {
        margin: 8px 0 0;
      }
    `,
  ],
})
export class EducationalDiagnosisPage implements HasUnsavedChanges {
  private readonly api = inject(DiagnosisApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly id = input.required<string>();
  protected readonly diagnosis = signal<EducationalDiagnosis | null>(null);
  protected readonly above = diagnosisAbove(() => this.diagnosis()?.student);
  protected readonly error = signal<string | null>(null);
  protected readonly guardianError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly actions = computed<BarAction[]>(() => {
    const diagnosis = this.diagnosis();
    const all: (BarAction | false)[] = [
      !!diagnosis?.canEdit && {
        key: 'cancel',
        labelKey: 'diagnosis.educational.cancel.action',
        waits: this.busy(),
        run: () => this.cancel(),
      },
      !!diagnosis?.canApprove && {
        key: 'review',
        labelKey: 'diagnosis.approval.open',
        isMain: true,
        link: ['/diagnosis/educational-diagnoses', this.id(), 'review'],
      },
    ];
    return all.filter((action) => action !== false);
  });
  private readonly line = viewChild(WeakPointLineCard);
  private readonly consent = viewChild(ConsentCard);

  constructor() {
    // Here for the card of what is newly linked too, which goes as a whole once nothing is left in it.
    focusAfterRemoval(this.diagnosis);
    toObservable(this.id)
      .pipe(
        switchMap((id) => {
          this.diagnosis.set(null);
          this.error.set(null);
          this.guardianError.set(null);
          this.loading.set(true);
          return this.api.diagnosis(id).pipe(
            catchError((e: ApiError) => {
              this.loading.set(false);
              this.error.set(diagnosisErrorKey(e));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((d) => {
        this.loading.set(false);
        this.diagnosis.set(d);
      });
  }

  hasUnsavedChanges(): boolean {
    return !!this.line()?.hasUnsavedChanges() || !!this.consent()?.hasUnsavedChanges();
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  /** What was chosen about the guardian. A Supervisor also reads what they can still choose. */
  protected guardianText({ tellGuardian, canEdit }: EducationalDiagnosis): string {
    if (tellGuardian) return 'true';
    if (tellGuardian === null) return canEdit ? 'undecided' : 'notChosen';
    return canEdit ? 'false' : 'notTold';
  }

  protected async tell(tellGuardian: boolean): Promise<void> {
    const diagnosis = this.diagnosis();
    if (!diagnosis) return;
    if (
      tellGuardian &&
      !(await this.confirm.ask({
        titleKey: 'diagnosis.guardian.confirmTitle',
        messageKey: 'diagnosis.guardian.confirmMessage',
        acceptKey: 'diagnosis.guardian.yes',
      }))
    ) {
      return;
    }
    this.busy.set(true);
    this.guardianError.set(null);
    this.api.setTellGuardian(diagnosis, tellGuardian).subscribe({
      next: (d) => {
        this.busy.set(false);
        if (d.id === this.id()) this.diagnosis.set(d);
        this.notifications.success('diagnosis.saved');
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.guardianError.set(diagnosisErrorKey(e));
        if (isOutdated(e)) this.reload(diagnosis.id);
      },
    });
  }

  /** Asks for the optional reason first. The diagnosis stays as history. */
  private cancel(): void {
    const diagnosis = this.diagnosis();
    if (!diagnosis) return;
    this.dialog
      .open<ReasonDialog<EducationalDiagnosis>, unknown, DialogResult<EducationalDiagnosis>>(
        ReasonDialog,
        reasonDialog({
          titleKey: 'diagnosis.educational.cancel.title',
          introKey: 'diagnosis.educational.cancel.intro',
          labelKey: 'diagnosis.educational.cancel.reason',
          actionKey: 'diagnosis.educational.cancel.action',
          required: false,
          danger: true,
          send: (reason) => this.api.cancelDiagnosis(diagnosis, reason),
        }),
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated(diagnosis.id, result.error);
          return;
        }
        this.changed(result.done);
        this.notifications.success('diagnosis.educational.cancel.done');
      });
  }

  protected changed(diagnosis: EducationalDiagnosis): void {
    this.error.set(null);
    if (diagnosis.id === this.id()) this.diagnosis.set(diagnosis);
  }

  /** Loads the diagnosis again, and says why it was out of date when there is a reason. */
  protected outdated(id: string, error: ApiError | null): void {
    this.error.set(error && diagnosisErrorKey(error));
    this.reload(id);
  }

  /** Another Supervisor changed it meanwhile: show it as it is now. */
  protected reload(id: string): void {
    this.api
      .diagnosis(id)
      .pipe(catchError(() => EMPTY))
      .subscribe((d) => {
        if (d.id === this.id()) this.diagnosis.set(d);
      });
  }
}
