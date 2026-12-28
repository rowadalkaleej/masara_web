import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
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
  PageQuery,
  Tag,
  translationChanges,
} from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ErasureRequestItem } from '../data-access/erasure.models';
import { SP } from '../data-access/permissions';
import { DayPipe, ERASURE_DIALOG, relationKey } from '../ui/erasure-ui';
import { StudentNamePipe } from '../ui/student-ui';
import { ApproveDialog, ApproveDialogData, ApproveResult } from './approve-dialog';
import { ErasureStore } from './erasure.store';
import { ExtendDialog } from './extend-dialog';
import { RefuseDialog } from './refuse-dialog';

/** Requests for erasure, those that wait first. Whoever decides approves, refuses or extends them here. */
@Component({
  selector: 'app-requests-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
            [ngModel]="open()"
            (ngModelChange)="show($event)"
            [aria-label]="'students.erasure.list.show' | transloco"
          >
            <mat-option [value]="true">{{ 'students.erasure.list.open' | transloco }}</mat-option>
            <mat-option [value]="false">{{
              'students.erasure.list.decided' | transloco
            }}</mat-option>
            <mat-option [value]="null">{{ 'students.erasure.list.all' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    @if (requests.failed()) {
      <app-load-failed (retry)="requests.reload()" />
    } @else {
      <app-data-table
        [columns]="columns()"
        [items]="requests.value()?.items ?? []"
        [totalCount]="requests.value()?.totalCount ?? 0"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="requests.loading()"
        (pageChange)="paging.set($event)"
      >
        <ng-template #cell let-row let-column="column">
          @let r = asRequest(row);
          @switch (column.field) {
            @case ('student') {
              <div class="lines">
                @if (r.studentNameAr) {
                  <a [routerLink]="['/students', r.studentId]"
                    ><bdi>{{ nameOf(r) | studentName }}</bdi></a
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
                <bdi>{{ r.recordedAt | appDate }}</bdi>
                @if (r.recordedByName) {
                  <bdi class="muted">{{ r.recordedByName }}</bdi>
                }
              </div>
            }
            @case ('due') {
              <div class="lines">
                <bdi>{{ r.dueOn | day }}</bdi>
                @if (r.daysLeft !== null) {
                  @if (r.daysLeft < 0) {
                    <app-tag tone="danger">{{
                      'students.erasure.list.daysLate' | transloco: { days: -r.daysLeft }
                    }}</app-tag>
                  } @else if (r.daysLeft === 0) {
                    <app-tag tone="danger">{{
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
                    @if (d.byName) {
                      · <bdi>{{ d.byName }}</bdi>
                    }
                  </span>
                  <span [class.failed]="d.telling === 'Failed'" class="muted">{{
                    'students.erasure.telling.' + d.telling | transloco
                  }}</span>
                </div>
              } @else if (canDecide()) {
                <div class="buttons">
                  <button matButton="outlined" type="button" (click)="approve(r)">
                    {{ 'students.erasure.approve.action' | transloco }}
                  </button>
                  <button matButton="outlined" type="button" (click)="refuse(r)">
                    {{ 'students.erasure.refuse.action' | transloco }}
                  </button>
                  @if (!r.extension && r.daysLeft !== null && r.daysLeft > 0) {
                    <button matButton="outlined" type="button" (click)="extend(r)">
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
    .buttons {
      display: flex;
      gap: 8px;
      padding-block: 8px;
    }
    .failed {
      color: var(--color-danger);
    }
  `,
})
export class RequestsTab {
  private readonly api = inject(ErasureApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly store = inject(ErasureStore);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly canDecide = computed(() => this.auth.hasPermission(SP.erasureDecide));
  protected readonly open = signal<boolean | null>(true);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly requests = new Loaded(() => {
    const { page, pageSize } = this.paging();
    return this.api.requests({ open: this.open(), page, pageSize });
  });
  protected readonly relationKey = relationKey;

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
    // The rows stay on the screen while the next ones are read.
    effect(() => {
      this.paging();
      this.open();
      this.requests.reload();
    });
  }

  protected asRequest(row: unknown): ErasureRequestItem {
    return row as ErasureRequestItem;
  }

  protected nameOf(r: ErasureRequestItem) {
    return { fullNameAr: r.studentNameAr!, fullNameEn: r.studentNameEn };
  }

  protected show(open: boolean | null): void {
    this.open.set(open);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected approve(request: ErasureRequestItem): void {
    this.dialog
      .open<ApproveDialog, ApproveDialogData, ApproveResult>(ApproveDialog, {
        ...ERASURE_DIALOG,
        data: { request, store: this.store },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'erased') this.notifications.success('students.erasure.approve.done');
        // Read again after a refusal too: the hold or the status behind it can be new.
        this.requests.reload();
      });
  }

  protected refuse(request: ErasureRequestItem): void {
    this.dialog
      .open<RefuseDialog, ErasureRequestItem, boolean>(RefuseDialog, {
        ...ERASURE_DIALOG,
        data: request,
      })
      .afterClosed()
      .subscribe((done) => this.after(done, 'students.erasure.refuse.done'));
  }

  protected extend(request: ErasureRequestItem): void {
    this.dialog
      .open<ExtendDialog, ErasureRequestItem, boolean>(ExtendDialog, {
        ...ERASURE_DIALOG,
        data: request,
      })
      .afterClosed()
      .subscribe((done) => this.after(done, 'students.erasure.extend.done'));
  }

  private after(done: boolean | undefined, message: string): void {
    if (done) this.notifications.success(message);
    this.requests.reload();
  }
}
