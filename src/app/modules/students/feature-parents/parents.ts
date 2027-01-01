import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  Loaded,
  LoadFailed,
  LocalNamePipe,
  LocalPhonePipe,
  PageHeader,
  PageQuery,
  Skeleton,
  Tag,
  translationChanges,
  TextLangDirective,
  LocalPairPipe,
  personName,
} from '@shared';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import { ParentDetails, ParentListItem } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentNamePipe, addressLine } from '../ui/student-ui';

/** Parents of the branch's students: find by name, ID or phone (frontend.md). */
@Component({
  selector: 'app-parents-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    Tag,
    LocalNamePipe,
    LocalPhonePipe,
    MatFormField,
    MatPrefix,
    MatInput,
    MatIcon,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'students.parents.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('students.noBranch' | transloco)"
    />
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'students.parents.search' | transloco"
        />
      </mat-form-field>
    </div>
    <app-data-table
      [name]="'students.parents.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      dataKey="userId"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('name') {
            <a [routerLink]="row.userId"
              ><bdi>{{ name(row) }}</bdi></a
            >
          }
          @case ('phone') {
            <span dir="ltr">{{ (row.phone | localPhone) || '—' }}</span>
          }
          @case ('email') {
            <span dir="ltr">{{ row.email }}</span>
          }
          @case ('signIn') {
            @if (row.hasParentRole && row.isActive) {
              <app-tag tone="success">{{ 'students.parents.canSignIn' | transloco }}</app-tag>
            } @else {
              <app-tag tone="neutral">{{ 'students.parents.noSignIn' | transloco }}</app-tag>
            }
          }
          @default {
            <bdi>{{ row[column.field] }}</bdi>
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'students.parents.empty' | transloco" />
    </app-data-table>
  `,
})
export class ParentsList {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  private readonly transloco = inject(TranslocoService);
  protected readonly branch = this.context.activeBranch;
  protected readonly search = signal('');
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'name', header: t('students.fields.name') },
      { field: 'phone', header: t('students.guardians.phone') },
      { field: 'email', header: t('students.guardians.email') },
      {
        field: 'childrenCount',
        header: t('students.parents.children'),
        width: '7rem',
        numeric: true,
      },
      { field: 'signIn', header: t('students.parents.signIn'), width: '9rem' },
    ];
  });

  protected readonly list = Loaded.paged(() => {
    const branchId = this.context.activeBranchId();
    return branchId
      ? this.api.parents(branchId, { search: this.search().trim(), ...this.paging() })
      : null;
  });

  protected name(row: ParentListItem): string {
    return personName(this.lang(), row.fullName, row.fullNameEn);
  }
}

/** One parent: their person fields, every child linked to them and their sign-in state. */
@Component({
  selector: 'app-parent-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    PageHeader,
    Tag,
    StudentNamePipe,
    LocalPairPipe,
    LoadFailed,
    Skeleton,
    EmptyState,
    TextLangDirective,
  ],
  template: `
    @if (details(); as d) {
      <app-page-header
        [title]="d.parent.fullName"
        [subtitle]="d.parent.fullNameEn ?? ''"
        [above]="[{ labelKey: 'students.parents.title', link: '/students/parents' }]"
      />
      <section class="card">
        <dl class="fields">
          <dt>{{ 'students.guardians.phone' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ d.parent.phone ?? '—' }}</bdi>
          </dd>
          <dt>{{ 'students.guardians.email' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ d.parent.email }}</bdi>
          </dd>
          <dt>{{ 'students.fields.idNumber' | transloco }}</dt>
          <dd>
            <bdi dir="ltr">{{ d.parent.nationalId ?? '—' }}</bdi>
          </dd>
          <dt>{{ 'students.fields.idIssueDate' | transloco }}</dt>
          <dd>
            <bdi>{{ d.parent.person.idIssueDate | appDate }}</bdi>
          </dd>
          <dt>{{ 'students.fields.idExpiryDate' | transloco }}</dt>
          <dd>
            <bdi>{{ d.parent.person.idExpiryDate | appDate }}</bdi>
          </dd>
          <dt>{{ 'students.guardians.occupation' | transloco }}</dt>
          <dd>
            <bdi>{{ d.parent.occupation ?? '—' }}</bdi>
          </dd>
          <dt>{{ 'students.guardians.employer' | transloco }}</dt>
          <dd>
            <bdi>{{ d.parent.person.employer ?? '—' }}</bdi>
          </dd>
          <dt>{{ 'students.sections.address' | transloco }}</dt>
          <dd>
            <bdi>{{ line(d) }}</bdi>
          </dd>
          <dt>{{ 'students.parents.signIn' | transloco }}</dt>
          <dd>
            @if (d.parent.hasParentRole && d.parent.isActive) {
              <app-tag tone="success">{{ 'students.parents.canSignIn' | transloco }}</app-tag>
            } @else {
              <app-tag tone="neutral">{{ 'students.parents.noSignIn' | transloco }}</app-tag>
            }
            @if (d.parent.invitationPending) {
              <span class="muted">{{ 'students.guardians.invitationPending' | transloco }}</span>
            }
          </dd>
        </dl>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'students.parents.children' | transloco }}</h2>
        <ul class="plain">
          @for (c of d.children; track c.studentId) {
            <li class="row">
              @if (c.isLimited) {
                <span
                  ><bdi>{{ c | studentName }}</bdi></span
                >
              } @else {
                <a [routerLink]="['/students', c.studentId]"
                  ><bdi>{{ c | studentName }}</bdi></a
                >
              }
              <app-tag tone="neutral">{{ 'students.relations.' + c.relation | transloco }}</app-tag>
              @if (c.isPrimary) {
                <app-tag tone="information">{{
                  'students.guardians.isPrimary' | transloco
                }}</app-tag>
              }
              <span
                ><bdi>{{ c | localPair: 'branch' }}</bdi> ·
                <bdi>{{ c | localPair: 'grade' }}</bdi></span
              >
            </li>
          }
        </ul>
      </section>
    } @else if (missing()) {
      <app-page-header
        [title]="'students.parents.title' | transloco"
        [above]="[{ labelKey: 'students.parents.title', link: '/students/parents' }]"
      />
      <p class="card">{{ 'students.parents.notFound' | transloco }}</p>
    } @else if (failed()) {
      <app-page-header
        [title]="'students.parents.title' | transloco"
        [above]="[{ labelKey: 'students.parents.title', link: '/students/parents' }]"
      />
      <app-load-failed (retry)="tryAgain()" />
    } @else if (branchId()) {
      <app-skeleton kind="form" />
    } @else {
      <app-page-header
        [title]="'students.parents.title' | transloco"
        [above]="[{ labelKey: 'students.parents.title', link: '/students/parents' }]"
      />
      <app-empty-state [title]="'students.noBranch' | transloco" />
    }
  `,
  styles: `
    .fields {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) 1fr;
      gap: 8px 12px;
      margin: 0;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .plain {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 8px;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    section {
      margin-block-end: 16px;
    }
  `,
})
export class ParentDetailsPage {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  readonly id = input.required<string>();
  protected readonly branchId = this.context.activeBranchId;
  protected readonly missing = signal(false);
  protected readonly failed = signal(false);
  private readonly reload = signal(0);
  protected readonly details = toSignal(
    combineLatest([
      toObservable(this.id),
      toObservable(this.context.activeBranchId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([id, branchId]) => {
        this.missing.set(false);
        this.failed.set(false);
        if (!branchId) return of(null);
        return this.api.parent(branchId, id).pipe(
          catchError((e: ApiError) => {
            (e.status === 404 ? this.missing : this.failed).set(true);
            return of(null);
          }),
        );
      }),
    ),
    { initialValue: null },
  );

  protected tryAgain(): void {
    this.reload.update((n) => n + 1);
  }

  protected line(d: ParentDetails): string {
    return addressLine(d.parent.person.address);
  }
}
