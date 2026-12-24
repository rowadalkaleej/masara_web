import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, PageHeader } from '@shared';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { Referral } from '../data-access/models';
import { DX_STYLES, DxNamePipe, ReferralStateTag, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { DeclineDialog, DeclineResult } from './decline-dialog';

/**
 * One referral, for its sender and for Supervisors (notifications link here): the report, its state and, when it
 * was declined, the reason. Accept and Decline show when the API says the caller can decide.
 */
@Component({
  selector: 'app-referral-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    DxNamePipe,
    ReferralStateTag,
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.referrals.title' | transloco"
      [subtitle]="referral() ? (referral()!.student | dxName) : ''"
    >
      <div actions>
        @if (referral()?.canDecide) {
          <button matButton="outlined" type="button" [disabled]="busy()" (click)="decline()">
            {{ 'diagnosis.referrals.decline.action' | transloco }}
          </button>
          <button matButton="filled" type="button" [disabled]="busy()" (click)="accept()">
            {{ 'diagnosis.referrals.accept.action' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (referral(); as r) {
      <section class="card">
        <dl class="fields">
          <dt>{{ 'diagnosis.referrals.fields.state' | transloco }}</dt>
          <dd><app-referral-state [state]="r.state" /></dd>
          <dt>{{ 'diagnosis.student.title' | transloco }}</dt>
          <dd>
            {{ r.student | dxName }} · <bdi dir="ltr">{{ r.student.studentNumber }}</bdi>
          </dd>
          <dt>{{ 'diagnosis.student.status' | transloco }}</dt>
          <dd>{{ 'diagnosis.student.statuses.' + r.student.status | transloco }}</dd>
          <dt>{{ 'diagnosis.referrals.fields.sentBy' | transloco }}</dt>
          <dd>{{ r.sentBy | dxName }}</dd>
          <dt>{{ 'diagnosis.referrals.fields.sentAt' | transloco }}</dt>
          <dd>{{ r.sentAt | appDate: 'datetime' }}</dd>
          @if (r.decidedAt) {
            <dt>{{ 'diagnosis.referrals.fields.decidedBy' | transloco }}</dt>
            <dd>{{ r.decidedBy | dxName }}</dd>
            <dt>{{ 'diagnosis.referrals.fields.decidedAt' | transloco }}</dt>
            <dd>{{ r.decidedAt | appDate: 'datetime' }}</dd>
          }
        </dl>
      </section>
      @if (r.declineReason) {
        <section class="card">
          <h2 class="card-title">{{ 'diagnosis.referrals.fields.declineReason' | transloco }}</h2>
          <p class="text" dir="auto">{{ r.declineReason }}</p>
        </section>
      }
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.referrals.fields.report' | transloco }}</h2>
        <p class="text" dir="auto">{{ r.report }}</p>
      </section>
      @if (r.educationalDiagnosisId; as id) {
        <section class="card">
          <h2 class="card-title">{{ 'diagnosis.educational.title' | transloco }}</h2>
          <a [routerLink]="['/diagnosis/educational-diagnoses', id]">{{
            'diagnosis.referrals.openDiagnosis' | transloco
          }}</a>
        </section>
      }
    }
  `,
  styles: [DX_STYLES],
})
export class ReferralPage {
  private readonly api = inject(DiagnosisApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly id = input.required<string>();
  protected readonly referral = signal<Referral | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    toObservable(this.id)
      .pipe(
        switchMap((id) => {
          this.referral.set(null);
          this.error.set(null);
          return this.load(id);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((r) => this.referral.set(r));
  }

  protected async accept(): Promise<void> {
    const referral = this.referral();
    if (!referral) return;
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.referrals.accept.title',
      messageKey: 'diagnosis.referrals.accept.message',
      acceptKey: 'diagnosis.referrals.accept.action',
    });
    if (!ok) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.acceptReferral(referral.id).subscribe({
      next: (r) => {
        this.decided(r, 'diagnosis.referrals.accept.done');
      },
      error: (e: ApiError) => this.failed(referral.id, e),
    });
  }

  protected decline(): void {
    const referral = this.referral();
    if (!referral) return;
    this.error.set(null);
    this.dialog
      .open<DeclineDialog, string, DeclineResult>(DeclineDialog, {
        width: '36rem',
        maxWidth: 'calc(100vw - 32px)',
        disableClose: true,
        data: referral.id,
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) this.failed(referral.id, result.error);
        else this.decided(result.referral, 'diagnosis.referrals.decline.done');
      });
  }

  private load(id: string) {
    return this.api.referral(id).pipe(
      catchError((e: ApiError) => {
        this.error.set(diagnosisErrorKey(e));
        return EMPTY;
      }),
    );
  }

  private decided(referral: Referral, messageKey: string): void {
    this.busy.set(false);
    // The page may have moved to another referral while the request ran.
    if (referral.id === this.id()) this.referral.set(referral);
    this.notifications.success(messageKey);
  }

  /** Says why, and shows the referral as it is now: someone else may have decided it. */
  private failed(id: string, e: ApiError): void {
    this.busy.set(false);
    if (id !== this.id()) return;
    this.error.set(diagnosisErrorKey(e));
    if (e.code !== 'diagnosis.referrals.already_decided') return;
    this.api
      .referral(id)
      .pipe(catchError(() => EMPTY))
      .subscribe((r) => {
        if (r.id === this.id()) this.referral.set(r);
      });
  }
}
