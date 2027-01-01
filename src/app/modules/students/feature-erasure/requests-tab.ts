import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { AuthService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  LocalPhonePipe,
  Tag,
  translationChanges,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ErasureRequestItem } from '../data-access/erasure.models';
import { SP } from '../data-access/permissions';
import { ErasureDialogs } from '../ui/erasure-dialogs';
import { DayPipe, relationKey, studentOf } from '../ui/erasure-ui';
import { StudentNamePipe } from '../ui/student-ui';
import { ApproveDialog, ApproveDialogData, ApproveResult } from './approve-dialog';
import { ErasureStore } from './erasure.store';
import { ExtendDialog } from './extend-dialog';
import { RefuseDialog } from './refuse-dialog';

/** Which requests are shown; those that wait when the address does not say. Also the names of their texts. */
const SHOWS = ['open', 'decided', 'all'] as const;

function queryOf(params: ParamMap) {
  const numberAt = (name: string, isRight: (n: number) => boolean, otherwise: number) => {
    const n = Number(params.get(name));
    return Number.isInteger(n) && isRight(n) ? n : otherwise;
  };
  return {
    show: SHOWS.find((s) => s === params.get('show')) ?? 'open',
    page: numberAt('page', (n) => n > 0, 1),
    pageSize: numberAt('pageSize', (n) => [10, 20, 50, 100].includes(n), 20),
  };
}

/** Requests for erasure, those that wait first. Whoever decides approves, refuses or extends them here. */
@Component({
  selector: 'app-requests-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    FormsModule,
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    DayPipe,
    LocalPhonePipe,
    StudentNamePipe,
    DataTable,
    EmptyState,
    LoadFailed,
    Tag,
    MatButton,
    MatFormField,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.erasure.list.show' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            id="erasure-show"
            [ngModel]="query().show"
            (ngModelChange)="go({ show: $event === 'open' ? null : $event, page: null })"
            [aria-label]="'students.erasure.list.show' | transloco"
          >
            @for (s of shows; track s) {
              <mat-option [value]="s">{{ 'students.erasure.list.' + s | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (requests.failed()) {
      <app-load-failed (retry)="requests.reload()" />
    } @else {
      <app-data-table
        [name]="'students.erasure.tabs.requests' | transloco"
        [columns]="columns()"
        [items]="requests.value()?.items ?? []"
        [totalCount]="requests.value()?.totalCount ?? 0"
        [page]="query().page"
        [pageSize]="query().pageSize"
        [loading]="requests.loading()"
        (pageChange)="go({ page: $event.page, pageSize: $event.pageSize })"
      >
        <ng-template #cell let-row let-column="column">
          @let r = asRequest(row);
          @switch (column.field) {
            @case ('student') {
              <div class="lines">
                @if (r.studentNameAr) {
                  <a [routerLink]="['/students', r.studentId]"
                    ><bdi>{{ studentOf(r) | studentName }}</bdi></a
                  >
                  <bdi dir="ltr" class="mono">{{ r.studentNumber }}</bdi>
                } @else {
                  <span>{{ 'students.erasure.list.erased' | transloco }}</span>
                }
              </div>
            }
            @case ('askedBy') {
              <div class="lines">
                <span>{{ 'students.erasure.askers.' + r.askedBy | transloco }}</span>
                @if (r.name) {
                  <span
                    ><bdi>{{ r.name }}</bdi>
                    @if (r.relation; as relation) {
                      ·
                      @if (relationKey(relation); as key) {
                        {{ key | transloco }}
                      } @else {
                        <bdi>{{ relation }}</bdi>
                      }
                    }
                  </span>
                }
                @if (r.contact) {
                  <bdi dir="ltr">{{ r.contact | localPhone }}</bdi>
                }
                @if (r.guardianshipProof) {
                  <span class="muted"
                    >{{ 'students.erasure.list.proof' | transloco }}
                    <bdi>{{ r.guardianshipProof }}</bdi></span
                  >
                }
              </div>
            }
            @case ('recorded') {
              <div class="lines">
                <bdi class="day">{{ r.recordedAt | appDate }}</bdi>
                @if (r.isRecordedByHidden) {
                  <span class="muted">{{ 'audit.nameUnavailable' | transloco }}</span>
                } @else if (r.recordedByName) {
                  <bdi class="muted">{{ r | personName: 'recordedBy' }}</bdi>
                }
              </div>
            }
            @case ('due') {
              <div class="lines">
                <bdi class="day">{{ r.dueOn | day }}</bdi>
                @if (r.daysLeft !== null) {
                  @if (r.daysLeft < 0) {
                    <app-tag tone="problem">{{
                      'students.erasure.list.daysLate' | transloco: { days: -r.daysLeft }
                    }}</app-tag>
                  } @else if (r.daysLeft === 0) {
                    <app-tag tone="problem">{{
                      'students.erasure.list.lastDay' | transloco
                    }}</app-tag>
                  } @else {
                    <span>{{
                      'students.erasure.list.daysLeft' | transloco: { days: r.daysLeft }
                    }}</span>
                  }
                }
                @if (r.extension; as e) {
                  <span class="muted">
                    {{ 'students.erasure.list.extended' | transloco: { days: e.days } }}
                    @if (e.reason) {
                      · <bdi>{{ e.reason }}</bdi>
                    }
                  </span>
                  <span class="muted">{{
                    'students.erasure.telling.' + e.telling | transloco
                  }}</span>
                }
              </div>
            }
            @case ('decision') {
              @if (r.decision; as d) {
                <div class="lines">
                  <app-tag [tone]="d.decision === 'Approved' ? 'success' : 'neutral'">{{
                    'students.erasure.decisions.' + d.decision | transloco
                  }}</app-tag>
                  @if (d.refusalReason) {
                    <span>{{ 'students.erasure.refusals.' + d.refusalReason | transloco }}</span>
                  }
                  @if (d.note) {
                    <bdi>{{ d.note }}</bdi>
                  }
                  <span class="muted"
                    ><bdi>{{ d.at | appDate }}</bdi>
                    @if (d.isByHidden) {
                      · {{ 'audit.nameUnavailable' | transloco }}
                    } @else if (d.byName) {
                      · <bdi>{{ d | personName: 'by' }}</bdi>
                    }
                  </span>
                  <span [class.failed]="d.telling === 'Failed'" class="muted">{{
                    'students.erasure.telling.' + d.telling | transloco
                  }}</span>
                </div>
              } @else if (canDecide()) {
                @let name = studentOf(r) | studentName;
                <div class="buttons">
                  <button
                    matButton="outlined"
                    type="button"
                    [attr.aria-label]="'students.erasure.approve.named' | transloco: { name }"
                    (click)="approve(r)"
                  >
                    {{ 'students.erasure.approve.action' | transloco }}
                  </button>
                  <button
                    matButton="outlined"
                    type="button"
                    [attr.aria-label]="'students.erasure.refuse.named' | transloco: { name }"
                    (click)="refuse(r)"
                  >
                    {{ 'students.erasure.refuse.action' | transloco }}
                  </button>
                  @if (!r.extension && r.daysLeft !== null && r.daysLeft > 0) {
                    <button
                      matButton="outlined"
                      type="button"
                      [attr.aria-label]="'students.erasure.extend.named' | transloco: { name }"
                      (click)="extend(r)"
                    >
                      {{ 'students.erasure.extend.action' | transloco }}
                    </button>
                  }
                </div>
              } @else {
                {{ 'students.erasure.list.open' | transloco }}
              }
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'students.erasure.list.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    .lines {
      display: grid;
      gap: 4px;
      justify-items: start;
      padding-block: 8px;
      overflow-wrap: anywhere;
    }
    /* On a phone one stands below the other, and no text breaks inside its button. */
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-block: 8px;
    }
    .buttons button {
      flex: none;
      white-space: nowrap;
    }
    .day {
      white-space: nowrap;
    }
    .failed {
      color: var(--color-danger);
    }
  `,
})
export class RequestsTab {
  private readonly api = inject(ErasureApi);
  private readonly auth = inject(AuthService);
  private readonly dialogs = inject(ErasureDialogs);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly store = inject(ErasureStore);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly canDecide = computed(() => this.auth.hasPermission(SP.erasureDecide));
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  /** From the address, so that Back returns to the same list. Another tab in it changes nothing here. */
  protected readonly query = computed(() => queryOf(this.params()), {
    equal: (a, b) => a.show === b.show && a.page === b.page && a.pageSize === b.pageSize,
  });
  protected readonly requests = new Loaded(() => {
    const { show, page, pageSize } = this.query();
    return this.api.requests({ open: show === 'all' ? null : show === 'open', page, pageSize });
  });
  protected readonly shows = SHOWS;
  protected readonly relationKey = relationKey;
  protected readonly studentOf = studentOf;

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const column = (field: string, header: string) => ({
      field,
      header: this.transloco.translate<string>(header),
    });
    return [
      column('student', 'students.erasure.list.student'),
      column('askedBy', 'students.erasure.request.askedBy'),
      column('recorded', 'students.erasure.list.recorded'),
      column('due', 'students.erasure.list.due'),
      column('decision', 'students.erasure.list.decision'),
    ];
  });

  constructor() {
    // The rows stay on the screen while the next ones are read. After a refusal too: the hold or the status behind it can be new.
    effect(() => {
      this.query();
      this.dialogs.closed();
      this.requests.reload();
    });
  }

  protected asRequest(row: unknown): ErasureRequestItem {
    return row as ErasureRequestItem;
  }

  protected go(queryParams: Params): void {
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }

  protected approve(request: ErasureRequestItem): void {
    this.dialogs
      .open<ApproveResult, ApproveDialogData>(ApproveDialog, { request, store: this.store })
      .subscribe((result) => this.say(result === 'erased', 'students.erasure.approve.done'));
  }

  protected refuse(request: ErasureRequestItem): void {
    this.dialogs
      .open<boolean, ErasureRequestItem>(RefuseDialog, request)
      .subscribe((done) => this.say(done, 'students.erasure.refuse.done'));
  }

  protected extend(request: ErasureRequestItem): void {
    this.dialogs
      .open<boolean, ErasureRequestItem>(ExtendDialog, request)
      .subscribe((done) => this.say(done, 'students.erasure.extend.done'));
  }

  private say(isDone: boolean | undefined, message: string): void {
    if (isDone) this.notifications.success(message);
  }
}
