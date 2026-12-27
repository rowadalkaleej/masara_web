import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, ConfirmService, LoadFailed, LocalNamePipe, PageHeader } from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { iepErrorKey } from '../data-access/iep.store';
import { IepSummary } from '../data-access/models';
import { IEP_STYLES, IepStatusTag } from '../ui/iep-ui';

/** Every IEP of a student, the newest first, each linking to its own page. */
@Component({
  selector: 'app-student-ieps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LoadFailed,
    LocalNamePipe,
    PageHeader,
    IepStatusTag,
    MatButton,
  ],
  template: `
    <app-page-header [title]="'iep.list.title' | transloco">
      <div actions>
        @if (ieps()) {
          <a matButton="outlined" [routerLink]="['/diagnosis/students', studentId()]">{{
            'iep.diagnosisPage' | transloco
          }}</a>
        }
      </div>
    </app-page-header>
    @if (refusal(); as r) {
      <div class="alert alert-danger" role="alert">
        <span>
          {{ r.key | transloco }}
          @if (r.draftIepId) {
            <a [routerLink]="['/iep/ieps', r.draftIepId]">{{ 'iep.list.openDraft' | transloco }}</a>
          }
        </span>
      </div>
    }
    @if (ieps(); as list) {
      @for (i of list; track i.id) {
        <section class="card">
          <div class="title">
            <h2 class="card-title">
              <a [routerLink]="['/iep/ieps', i.id]">
                {{ 'iep.list.from' | transloco }} <bdi>{{ i.createdAt | appDate }}</bdi>
              </a>
            </h2>
            <app-iep-status [status]="i.status" />
          </div>
          <dl class="fields">
            @if (i.status === 'Draft') {
              <dt>{{ 'iep.activateBy' | transloco }}</dt>
              <dd>
                <bdi>{{ i.activateBy | appDate }}</bdi>
              </dd>
            }
            @for (day of days; track day) {
              @if (i[day]; as date) {
                <dt>{{ 'iep.' + day | transloco }}</dt>
                <dd>
                  <bdi>{{ date | appDate }}</bdi>
                </dd>
              }
            }
            <dt>{{ 'iep.ageRange' | transloco }}</dt>
            <dd>{{ i.ageRange ? (i.ageRange | localName) : ('iep.setUp.noRange' | transloco) }}</dd>
            <dt>{{ 'iep.template' | transloco }}</dt>
            <dd>{{ i.template | localName }}</dd>
          </dl>
          @if (i.canMakeNewDraft) {
            <button
              class="new-draft"
              matButton="outlined"
              type="button"
              [disabled]="making()"
              (click)="makeDraft()"
            >
              {{ 'iep.list.newDraft.open' | transloco }}
            </button>
          }
        </section>
      } @empty {
        <section class="card">
          <p class="empty">{{ 'iep.list.empty' | transloco }}</p>
          <p class="muted">{{ 'iep.list.emptyHint' | transloco }}</p>
        </section>
      }
    } @else if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      .empty {
        margin-block-end: 4px;
        font-weight: 500;
      }
      .new-draft {
        margin-block-start: 12px;
      }
    `,
  ],
})
export class StudentIeps {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  readonly studentId = input.required<string>();
  protected readonly days = ['startDate', 'endDate'] as const;
  protected readonly ieps = signal<IepSummary[] | null>(null);
  protected readonly failed = signal(false);
  /** Why this reader gets no list. Trying again is of no use. */
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();
  protected readonly making = signal(false);
  /** Why no new Draft was made, and the Draft that is there already. */
  protected readonly refusal = signal<{ key: string; draftIepId: string | null } | null>(null);

  constructor() {
    merge(toObservable(this.studentId), this.again)
      .pipe(
        switchMap(() => {
          this.ieps.set(null);
          this.failed.set(false);
          this.error.set(null);
          return this.api.ofStudent(this.studentId()).pipe(
            catchError((e: ApiError) => {
              this.error.set(iepErrorKey(e));
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.ieps.set(list));
  }

  /** After a cancelled one, from the last approved diagnosis. It opens at once. */
  protected async makeDraft(): Promise<void> {
    const sure = await this.confirm.ask({
      titleKey: 'iep.list.newDraft.title',
      messageKey: 'iep.list.newDraft.message',
      acceptKey: 'iep.list.newDraft.send',
    });
    if (!sure || this.making()) return;
    this.making.set(true);
    this.refusal.set(null);
    this.api
      .makeDraft(this.studentId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ id }) => {
          this.notifications.success('iep.list.newDraft.done');
          void this.router.navigate(['/iep/ieps', id]);
        },
        error: (e: ApiError) => {
          this.making.set(false);
          const key = iepErrorKey(e);
          const draftIepId = (e.args?.['draftIepId'] ?? null) as string | null;
          this.refusal.set(key ? { key, draftIepId } : null);
          // Something changed since the list was read.
          if (e.code.startsWith('iep.')) this.again.next();
        },
      });
  }
}
