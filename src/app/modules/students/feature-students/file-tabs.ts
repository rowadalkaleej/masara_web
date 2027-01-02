import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  LoadedView,
  LocalPhonePipe,
  Tag,
  WaitsDirective,
  focusAfterRemoval,
  translationChanges,
  Skeleton,
  TextLangDirective,
  LocalPairPipe,
} from '@shared';
import { FormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { map, switchMap, tap } from 'rxjs';
import {
  EnrolmentItem,
  FamilyDetails,
  GuardianItem,
  PreviousSchoolItem,
  StudentDetails,
  StudentRelations,
  YearResults,
} from '../data-access/models';
import { SP } from '../data-access/permissions';
import { Answer } from '../data-access/answer';
import { StudentsApi } from '../data-access/students.api';
import {
  EnrolmentAction,
  EnrolmentDialog,
  EnrolmentDialogData,
  PreviousSchoolDialog,
  PreviousSchoolDialogData,
} from '../ui/enrolment-dialogs';
import { FamilyFields, familyForm, familyValue, resetFamily } from '../ui/family-form';
import { GuardianDialog, GuardianDialogData } from '../ui/guardian-dialog';
import { ResultsView } from '../ui/results-view';
import { StatusTag } from '../ui/status-tag';
import { StudentPermissions } from '../ui/student-permissions';
import { StudentNamePipe, addressLine, studentsErrorKey } from '../ui/student-ui';
import { YearResultDialog, YearResultDialogData } from '../ui/year-result-dialog';

const WIDE = { width: '56rem', maxWidth: 'calc(100vw - 32px)' };

/** A guardian's card: relation, phones, email, flags. */
@Component({
  selector: 'app-guardian-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, Tag, LocalPhonePipe, TextLangDirective],
  template: `
    <div class="g-head">
      <strong
        ><bdi>{{ g().parent.fullName }}</bdi></strong
      >
      <app-tag tone="neutral">{{ 'students.relations.' + g().relation | transloco }}</app-tag>
      @if (g().isPrimary) {
        <app-tag tone="information">{{ 'students.guardians.isPrimary' | transloco }}</app-tag>
      }
      @if (g().hasAccess && isSuspended()) {
        <app-tag tone="problem">{{
          'students.guardians.noAccessWhileSuspended' | transloco
        }}</app-tag>
      } @else if (g().hasAccess && isSuspended() === false) {
        <app-tag tone="success">{{ 'students.guardians.hasAccess' | transloco }}</app-tag>
      }
      @if (g().isEmergencyContact) {
        <app-tag tone="information">{{
          'students.guardians.isEmergencyContact' | transloco
        }}</app-tag>
      }
      @if (!g().isAlive) {
        <app-tag tone="neutral">{{ 'students.guardians.deceased' | transloco }}</app-tag>
      }
    </div>
    <div class="g-body">
      @if (g().parent.phone; as p) {
        <a [href]="'tel:' + p"
          ><bdi dir="ltr">{{ p | localPhone }}</bdi></a
        >
      }
      @if (g().parent.email; as e) {
        <a [href]="'mailto:' + e"
          ><bdi dir="ltr">{{ e }}</bdi></a
        >
      }
      @if (g().parent.occupation; as o) {
        <span
          ><bdi>{{ o }}</bdi></span
        >
      }
      @if (g().parent.invitationPending) {
        <span class="muted">{{ 'students.guardians.invitationPending' | transloco }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: 4px;
    }
    .g-head,
    .g-body {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
  `,
})
export class GuardianCard {
  readonly g = input.required<GuardianItem>();
  /** A suspension of the student stands: the guardian is kept out, whatever the link says. Null while that is not known. */
  readonly isSuspended = input<boolean | null>(false);
}

/** Family tab: all family information in one place (S3, S5): guardians, the family record, brothers and sisters. */
@Component({
  selector: 'app-file-family',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'has-gap' },
  imports: [
    RouterLink,
    TranslocoPipe,
    StudentNamePipe,
    LocalPairPipe,
    GuardianCard,
    FamilyFields,
    StatusTag,
    LoadFailed,
    Skeleton,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <header class="head">
        <h2 class="card-title" tabindex="-1" data-after-removal="title">
          {{ 'students.tabs.guardians' | transloco }}
        </h2>
        @if (canManageParents() && guardians.value()) {
          <button matButton="outlined" type="button" data-after-removal="add" (click)="add()">
            <mat-icon svgIcon="person_add" /> {{ 'students.guardians.add' | transloco }}
          </button>
        }
      </header>
      @if (guardians.value(); as known) {
        <ul class="plain">
          @for (g of known; track g.userId) {
            <li class="row">
              <app-guardian-card [g]="g" [isSuspended]="isSuspended()" class="grow" />
              @if (canManageParents()) {
                <button
                  matIconButton
                  type="button"
                  [appWaits]="guardians.loading()"
                  (click)="edit(g)"
                  [attr.aria-label]="
                    ('students.guardians.edit' | transloco) + ' · ' + g.parent.fullName
                  "
                >
                  <mat-icon svgIcon="edit" />
                </button>
                <button
                  matIconButton
                  type="button"
                  data-removes
                  [appWaits]="guardians.loading()"
                  (click)="remove(g)"
                  [attr.aria-label]="('common.remove' | transloco) + ' · ' + g.parent.fullName"
                >
                  <mat-icon svgIcon="link_off" />
                </button>
              }
            </li>
          } @empty {
            <li class="muted">{{ 'students.guardians.none' | transloco }}</li>
          }
        </ul>
      } @else if (guardians.failed()) {
        <app-load-failed (retry)="guardians.reload()" />
      } @else {
        <app-skeleton kind="list" />
      }
    </section>

    @if (relations().failed()) {
      <app-load-failed (retry)="relations().reload()" />
    }
    @if (!isRefused()) {
      @if (editing() ?? known()?.family; as f) {
        <section class="card">
          <header class="head">
            <h2 class="card-title">{{ 'students.tabs.family' | transloco }}</h2>
            @if (canManageParents() && !editing()) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="relations().loading()"
                (click)="startEdit(f)"
              >
                <mat-icon svgIcon="edit" /> {{ 'students.family.edit' | transloco }}
              </button>
            }
          </header>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          @if (editing(); as edited) {
            <form (submit)="$event.preventDefault(); saveFamily(edited)" novalidate>
              <app-family-fields [form]="form" [guardians]="known()?.guardians ?? []" />
              <div class="form-actions">
                <button matButton type="button" [appWaits]="saving()" (click)="cancelEdit()">
                  {{ 'common.cancel' | transloco }}
                </button>
                <button matButton="filled" type="submit" [appWaits]="saving()">
                  {{ 'common.save' | transloco }}
                </button>
              </div>
            </form>
          } @else {
            <dl class="fields">
              <dt>{{ 'students.family.cardNumber' | transloco }}</dt>
              <dd>
                <bdi dir="ltr">{{ f.familyCardNumber ?? '—' }}</bdi>
              </dd>
              <dt>{{ 'students.family.head' | transloco }}</dt>
              <dd>
                <bdi>{{ headName(f) }}</bdi>
              </dd>
              <dt>{{ 'students.family.address' | transloco }}</dt>
              <dd>
                <bdi>{{ line(f) }}</bdi>
              </dd>
              <dt>{{ 'students.family.membersCount' | transloco }}</dt>
              <dd>
                {{ f.membersCount ?? '—' }} ({{ f.sonsCount ?? '—' }} /
                {{ f.daughtersCount ?? '—' }})
              </dd>
              <dt>{{ 'students.family.housingType' | transloco }}</dt>
              <dd>
                <bdi>{{ f.housingType ?? '—' }}</bdi>
              </dd>
              <dt>{{ 'students.family.incomeLevel' | transloco }}</dt>
              <dd>
                <bdi>{{ f.incomeLevel ?? '—' }}</bdi>
              </dd>
              <dt>{{ 'students.family.parentsRelated' | transloco }}</dt>
              <dd>
                {{ yesNo(f.parentsRelated) | transloco }}
                <bdi>{{ f.parentsRelationText ?? '' }}</bdi>
              </dd>
              <dt>{{ 'students.family.hasFamilyProblems' | transloco }}</dt>
              <dd>{{ yesNo(f.hasFamilyProblems) | transloco }}</dd>
            </dl>
          }
        </section>
      }
    }
    @if (!relations().failed() && !isRefused()) {
      <section class="card">
        <h2 class="card-title">{{ 'students.tabs.siblings' | transloco }}</h2>
        @if (known(); as r) {
          <ul class="plain">
            @for (s of r.siblings; track s.studentId) {
              <li class="row">
                @if (s.isLimited) {
                  <span
                    ><bdi>{{ s | studentName }}</bdi></span
                  >
                } @else {
                  <a [routerLink]="['/students', s.studentId]"
                    ><bdi>{{ s | studentName }}</bdi></a
                  >
                }
                <span class="muted">{{ 'students.relations.' + s.relation | transloco }}</span>
                <span
                  ><bdi>{{ s | localPair: 'branch' }}</bdi> ·
                  <bdi>{{ s | localPair: 'grade' }}</bdi></span
                >
                @if (s.status && !s.isLimited) {
                  <app-status-tag [status]="s.status" />
                }
              </li>
            } @empty {
              <li class="muted">{{ 'students.siblings.none' | transloco }}</li>
            }
          </ul>
        } @else {
          <app-skeleton kind="list" />
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .plain {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 12px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .grow {
      flex: 1;
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(9rem, 14rem) 1fr;
      gap: 8px 16px;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
  `,
})
export class FileFamily {
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  readonly student = input.required<StudentDetails>();
  /** Read by the file. The API gives the family record and the brothers and sisters only to who may see the relations. */
  readonly relations = input.required<LoadedView<Answer<StudentRelations>>>();
  readonly isSuspended = input<boolean | null>(false);
  readonly changed = output<void>();
  /** The family record that filled the form. It is saved over that one, whatever is read meanwhile. */
  protected readonly editing = signal<FamilyDetails | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = familyForm();
  protected readonly canManageParents = computed(() => this.permissions.has(SP.parentsManage));

  private readonly studentId = computed(() => this.student().id);
  /** Read again with the file: each change of it gives another student. */
  protected readonly guardians = Loaded.following(
    () => this.api.guardians(this.student().id),
    this.studentId,
  );
  protected readonly known = computed(() => this.relations().value()?.given ?? null);
  protected readonly isRefused = computed(() => this.relations().value()?.given === null);

  constructor() {
    focusAfterRemoval(() => this.guardians.value());
  }

  protected headName(f: FamilyDetails): string {
    const head = this.known()?.guardians.find((g) => g.userId === f.headUserId);
    return head?.parent.fullName ?? '—';
  }

  protected line(f: FamilyDetails): string {
    return addressLine(f.address);
  }

  protected yesNo(v: boolean | null): string {
    return v === null ? 'students.unknown' : v ? 'students.yes' : 'students.no';
  }

  protected add(): void {
    const s = this.student();
    this.dialog
      .open<GuardianDialog, GuardianDialogData, boolean>(GuardianDialog, {
        ...WIDE,
        data: {
          branchId: s.branchId,
          linkedUserIds: (this.guardians.value() ?? []).map((g) => g.userId),
          save: (d) =>
            this.api.addGuardian(s.id, {
              userId: d.userId,
              parent: d.userId ? null : d.parent,
              link: d.link,
            }),
        },
      })
      .afterClosed()
      .subscribe((ok) => ok && this.done());
  }

  protected edit(g: GuardianItem): void {
    const s = this.student();
    let changedMeanwhile = false;
    this.dialog
      .open<GuardianDialog, GuardianDialogData, boolean>(GuardianDialog, {
        ...WIDE,
        data: {
          branchId: s.branchId,
          guardian: g,
          linkedUserIds: [],
          save: (d) =>
            this.api.updateGuardian(s.id, g, d.parent, d.link).pipe(
              tap({
                error: (e: ApiError) =>
                  (changedMeanwhile ||= e.code === 'common.concurrency_conflict'),
              }),
            ),
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) this.done();
        else if (changedMeanwhile) this.guardians.reload();
      });
  }

  protected async remove(g: GuardianItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'students.guardians.removeTitle',
      messageKey: 'students.guardians.removeMessage',
      params: { name: g.parent.fullName },
      danger: true,
    });
    if (!ok) return;
    this.api.removeGuardian(this.student().id, g.userId).subscribe({
      next: () => this.done(),
      error: (e: ApiError) => {
        const key = studentsErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }

  protected startEdit(f: FamilyDetails): void {
    resetFamily(this.form, f);
    this.error.set(null);
    this.editing.set(f);
  }

  protected cancelEdit(): void {
    this.editing.set(null);
  }

  protected saveFamily(f: FamilyDetails): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.api.updateFamily(f, familyValue(this.form)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.done();
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(studentsErrorKey(e));
        // At once, and not only by "Cancel": who leaves the tab comes back to what is stored now. The form stays as it is.
        if (e.code === 'common.concurrency_conflict') this.relations().reload();
      },
    });
  }

  private done(): void {
    this.notifications.success('students.saved');
    this.guardians.reload();
    this.relations().reload();
    this.changed.emit();
  }
}

/**
 * Relations tab (managers): every relation of the student, grouped: guardians (relation and degree), brothers and
 * sisters ("same family" or "added"). Add or remove a brother/sister link by student number. A sibling in another
 * branch shows only name, branch and grade (S10).
 */
@Component({
  selector: 'app-file-relations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'has-gap' },
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    StudentNamePipe,
    LocalPairPipe,
    Tag,
    MatButton,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatInput,
    DataTable,
    EmptyState,
    LoadFailed,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    @if (relations().failed()) {
      <app-load-failed (retry)="relations().reload()" />
    } @else {
      <section class="card">
        <h2 class="card-title">{{ 'students.tabs.guardians' | transloco }}</h2>
        <app-data-table
          [name]="'students.tabs.guardians' | transloco"
          dataKey="userId"
          [columns]="columns()"
          [items]="known()?.guardians ?? []"
          [loading]="relations().loading()"
          [paginated]="false"
        >
          <app-empty-state empty [title]="'students.guardians.none' | transloco" />
          <ng-template #cell let-row let-column="column">
            @switch (column.field) {
              @case ('name') {
                <bdi>{{ row.parent.fullName }}</bdi>
              }
              @case ('relation') {
                {{ 'students.relations.' + row.relation | transloco }}
              }
              @case ('hasAccess') {
                @if (!row.hasAccess) {
                  {{ 'students.no' | transloco }}
                } @else if (isSuspended()) {
                  {{ 'students.guardians.noAccessWhileSuspended' | transloco }}
                } @else if (isSuspended() === false) {
                  {{ 'students.yes' | transloco }}
                }
              }
              @default {
                <bdi>{{ row[column.field] }}</bdi>
              }
            }
          </ng-template>
        </app-data-table>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'students.tabs.siblings' | transloco }}</h2>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (known(); as r) {
          <ul class="plain">
            @for (s of r.siblings; track s.studentId) {
              <li class="row">
                @if (s.isLimited) {
                  <span
                    ><bdi>{{ s | studentName }}</bdi></span
                  >
                } @else {
                  <a [routerLink]="['/students', s.studentId]"
                    ><bdi>{{ s | studentName }}</bdi></a
                  >
                  <span dir="ltr" class="mono">{{ s.studentNumber }}</span>
                }
                <app-tag tone="neutral">{{
                  'students.relations.' + s.relation | transloco
                }}</app-tag>
                <app-tag [tone]="s.source === 'SameFamily' ? 'information' : 'neutral'">{{
                  'students.siblings.' + s.source | transloco
                }}</app-tag>
                <span
                  ><bdi>{{ s | localPair: 'branch' }}</bdi> ·
                  <bdi>{{ s | localPair: 'grade' }}</bdi></span
                >
                @if (canManage() && s.source === 'Added') {
                  <button
                    matIconButton
                    type="button"
                    data-removes
                    (click)="unlink(s.studentId)"
                    [attr.aria-label]="('common.remove' | transloco) + ' · ' + (s | studentName)"
                  >
                    <mat-icon svgIcon="link_off" />
                  </button>
                }
              </li>
            } @empty {
              <li class="muted">{{ 'students.siblings.none' | transloco }}</li>
            }
          </ul>
        } @else {
          <app-skeleton kind="list" />
        }
        @if (canManage()) {
          <form class="row" (submit)="$event.preventDefault(); link()">
            <mat-form-field>
              <input
                matInput
                name="siblingNumber"
                [(ngModel)]="number"
                dir="ltr"
                [attr.aria-label]="'students.siblings.byNumber' | transloco"
                [placeholder]="'students.siblings.byNumber' | transloco"
              />
            </mat-form-field>
            <button matButton="outlined" type="submit" data-after-removal="add">
              <mat-icon svgIcon="add_link" /> {{ 'students.siblings.add' | transloco }}
            </button>
          </form>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
    }
    .plain {
      list-style: none;
      padding: 0;
      margin: 0 0 12px;
      display: grid;
      gap: 8px;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
  `,
})
export class FileRelations {
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  readonly student = input.required<StudentDetails>();
  /** Read by the file, which has this tab only for who may read them. */
  readonly relations = input.required<LoadedView<Answer<StudentRelations>>>();
  readonly isSuspended = input<boolean | null>(false);
  protected readonly error = signal<string | null>(null);
  protected number = '';
  protected readonly canManage = computed(() => this.permissions.has(SP.relationsManage));
  protected readonly known = computed(() => this.relations().value()?.given ?? null);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'name', header: t('students.fields.name') },
      { field: 'relation', header: t('students.guardians.relation') },
      { field: 'kinshipDegree', header: t('students.guardians.kinshipDegree') },
      { field: 'hasAccess', header: t('students.guardians.hasAccess') },
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.known());
  }

  /** Finds the other student by number in the branch of this one, then links them. */
  protected link(): void {
    const number = this.number.trim();
    if (!number) return;
    this.error.set(null);
    this.api
      .students({ branchId: this.student().branchId, search: number, page: 1, pageSize: 5 })
      .pipe(
        switchMap((p) => {
          const other =
            p.items.find((x) => x.studentNumber.toUpperCase() === number.toUpperCase()) ??
            p.items[0];
          if (!other) throw { status: 404, code: 'students.siblings.not_found' } as ApiError;
          return this.api.addSibling(this.student().id, other.id);
        }),
      )
      .subscribe({
        next: () => {
          this.number = '';
          this.relations().reload();
        },
        error: (e: ApiError) =>
          this.error.set(
            e.code === 'students.siblings.not_found'
              ? 'students.errors.siblings.not_found'
              : studentsErrorKey(e),
          ),
      });
  }

  protected unlink(otherId: string): void {
    this.api.removeSibling(this.student().id, otherId).subscribe({
      next: () => this.relations().reload(),
      error: (e: ApiError) => this.error.set(studentsErrorKey(e)),
    });
  }
}

/** Enrolment tab: the timeline of enrolments; enrol, move, withdraw, transfer (ST3). */
@Component({
  selector: 'app-file-enrolment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalPairPipe,
    StatusTag,
    LoadFailed,
    Skeleton,
    MatButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <header class="head">
        <h2 class="card-title">{{ 'students.tabs.enrolment' | transloco }}</h2>
        <!-- Enrolling gives the focus to "Move", and withdrawing gives it back here. -->
        @if (canManage() && enrolments.value() && !current()) {
          <button
            matButton="filled"
            type="button"
            [appWaits]="waits()"
            data-removes="move"
            data-after-removal="add"
            data-removal-list="withdraw"
            (click)="open('enrol')"
          >
            <mat-icon svgIcon="how_to_reg" /> {{ 'students.enrolment.actions.enrol' | transloco }}
          </button>
        }
      </header>
      @if (enrolments.value(); as known) {
        <ol class="timeline">
          @for (e of known; track e.id) {
            <li>
              <div class="row">
                <strong
                  ><bdi>{{ e | localPair: 'grade' }}</bdi> ·
                  <bdi>{{ e | localPair: 'group' }}</bdi></strong
                >
                <app-status-tag [status]="e.status" />
              </div>
              <div class="muted">
                <bdi>{{ e | localPair: 'branch' }}</bdi> ·
                <bdi>{{ e | localPair: 'program' }}</bdi> ·
                <bdi>{{ e | localPair: 'startTerm' }}</bdi>&ngsp;
                @if (e.endTermId) {
                  → <bdi>{{ e | localPair: 'endTerm' }}</bdi>
                }
              </div>
              @if (canManage() && e.status === 'Enrolled') {
                <div class="row">
                  <button
                    matButton
                    type="button"
                    [appWaits]="waits()"
                    data-removes="move"
                    data-after-removal="add"
                    data-removal-list="move"
                    (click)="open('move', e)"
                  >
                    <mat-icon svgIcon="swap_horiz" />
                    {{ 'students.enrolment.actions.move' | transloco }}
                  </button>
                  <button
                    matButton
                    type="button"
                    [appWaits]="waits()"
                    data-removes="withdraw"
                    (click)="open('withdraw', e)"
                  >
                    <mat-icon svgIcon="logout" />
                    {{ 'students.enrolment.actions.withdraw' | transloco }}
                  </button>
                  @if (canTransfer()) {
                    <button
                      matButton
                      type="button"
                      [appWaits]="waits()"
                      data-removes="transfer"
                      data-after-removal="add"
                      data-removal-list="transfer"
                      (click)="open('transfer', e)"
                    >
                      <mat-icon svgIcon="move_up" />
                      {{ 'students.enrolment.actions.transfer' | transloco }}
                    </button>
                  }
                </div>
              }
            </li>
          } @empty {
            <li class="muted">{{ 'students.enrolment.none' | transloco }}</li>
          }
        </ol>
      } @else if (enrolments.failed()) {
        <app-load-failed (retry)="enrolments.reload()" />
      } @else {
        <app-skeleton kind="list" />
      }
    </section>
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .timeline {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .timeline li {
      border-inline-start: 3px solid var(--color-primary);
      padding-inline-start: 12px;
      display: grid;
      gap: 4px;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
  `,
})
export class FileEnrolment {
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  readonly student = input.required<StudentDetails>();
  /** The file is read again: a transfer changes the branch of the student. */
  readonly loading = input.required<boolean>();
  readonly changed = output<void>();
  protected readonly canManage = computed(() => this.permissions.has(SP.enrolmentsManage));
  protected readonly canTransfer = computed(() => this.permissions.has(SP.transfer));
  /** Read again with the file: each change of it gives another student. */
  protected readonly enrolments = Loaded.following(
    () => this.api.enrolments(this.student().id),
    () => this.student().id,
  );
  protected readonly waits = computed(() => this.loading() || this.enrolments.loading());
  protected readonly current = computed(() =>
    this.enrolments.value()?.find((e) => e.status === 'Enrolled'),
  );

  constructor() {
    focusAfterRemoval(this.enrolments.value);
  }

  protected open(action: EnrolmentAction, enrolment?: EnrolmentItem): void {
    this.dialog
      .open<EnrolmentDialog, EnrolmentDialogData, EnrolmentItem>(EnrolmentDialog, {
        ...WIDE,
        data: { action, student: this.student(), enrolment },
      })
      .afterClosed()
      .subscribe((item) => {
        if (!item) return;
        this.notifications.success('students.saved');
        this.enrolments.reload();
        this.changed.emit();
      });
  }
}

/** Previous schools with year and average (F6). */
@Component({
  selector: 'app-file-previous-schools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    DataTable,
    EmptyState,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <header class="head">
        <h2 class="card-title" tabindex="-1" data-after-removal="title">
          {{ 'students.tabs.previousSchools' | transloco }}
        </h2>
        @if (canManage()) {
          <button matButton="outlined" type="button" data-after-removal="add" (click)="edit()">
            <mat-icon svgIcon="add" /> {{ 'students.previousSchools.add' | transloco }}
          </button>
        }
      </header>
      <app-data-table
        [name]="'students.tabs.previousSchools' | transloco"
        [columns]="columns()"
        [items]="student().previousSchools"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('year') {
              <bdi dir="ltr">{{ row.year ?? '—' }}</bdi>
            }
            @case ('actions') {
              <button
                matIconButton
                type="button"
                [appWaits]="loading()"
                (click)="edit(row)"
                [attr.aria-label]="
                  ('students.previousSchools.edit' | transloco) + ' · ' + row.schoolName
                "
              >
                <mat-icon svgIcon="edit" />
              </button>
              <button
                matIconButton
                type="button"
                data-removes
                [appWaits]="loading()"
                (click)="remove(row)"
                [attr.aria-label]="('common.remove' | transloco) + ' · ' + row.schoolName"
              >
                <mat-icon svgIcon="delete" />
              </button>
            }
            @default {
              <bdi>{{ row[column.field] ?? '—' }}</bdi>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'students.previousSchools.none' | transloco" />
      </app-data-table>
    </section>
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
  `,
})
export class FilePreviousSchools {
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  readonly student = input.required<StudentDetails>();
  /** The file is read again, so the schools can be what they were before a save. */
  readonly loading = input.required<boolean>();
  readonly changed = output<void>();
  protected readonly canManage = computed(() => this.permissions.has(SP.studentsManage));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'schoolName', header: t('students.previousSchools.schoolName') },
      { field: 'year', header: t('students.previousSchools.year') },
      { field: 'lastGrade', header: t('students.previousSchools.lastGrade') },
      { field: 'average', header: t('students.previousSchools.average'), numeric: true },
      { field: 'curriculumType', header: t('students.previousSchools.curriculumType') },
      ...(this.canManage()
        ? [{ field: 'actions', header: t('common.actions'), numeric: true }]
        : []),
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.student());
  }

  protected edit(item?: PreviousSchoolItem): void {
    const id = this.student().id;
    this.dialog
      .open<PreviousSchoolDialog, PreviousSchoolDialogData, boolean>(PreviousSchoolDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          item,
          save: (input) =>
            item
              ? this.api.updatePreviousSchool(id, item.id, input)
              : this.api.addPreviousSchool(id, input),
        },
      })
      .afterClosed()
      .subscribe((ok) => ok && this.changed.emit());
  }

  protected async remove(item: PreviousSchoolItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'students.previousSchools.removeTitle',
      messageKey: 'students.previousSchools.removeMessage',
      params: { name: item.schoolName },
      danger: true,
    });
    if (ok)
      this.api
        .removePreviousSchool(this.student().id, item.id)
        .subscribe(() => this.changed.emit());
  }
}

/** Subjects and grades tab (S14): the results of each year in their layouts; the year result for approvers. */
@Component({
  selector: 'app-file-grades',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResultsView, LoadFailed, Skeleton],
  template: `
    @if (results().value(); as r) {
      <app-results-view
        [results]="r"
        [showActions]="canEditYear()"
        [loading]="results().loading()"
        (editYear)="editYear($event)"
      />
    } @else if (results().failed()) {
      <app-load-failed (retry)="results().reload()" />
    } @else {
      <app-skeleton kind="list" />
    }
  `,
})
export class FileGrades {
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly dialog = inject(MatDialog);
  /** Read by the file, which has this tab only for who may read them. */
  readonly results = input.required<LoadedView<YearResults[] | null>>();
  readonly studentId = input.required<string>();
  /** The API saves the result of a year for who may approve it. Entering scores is not enough. */
  protected readonly canEditYear = computed(() => this.permissions.has(SP.resultsApprove));

  protected editYear(year: YearResults): void {
    const studentId = this.studentId();
    const readLatest = () =>
      this.api
        .results(studentId, year.academicYearId)
        .pipe(map((years) => years.find((y) => y.academicYearId === year.academicYearId)));
    this.dialog
      .open<YearResultDialog, YearResultDialogData>(YearResultDialog, {
        width: '44rem',
        maxWidth: 'calc(100vw - 32px)',
        data: { year, readLatest },
      })
      .afterClosed()
      .subscribe(() => this.results().reload());
  }
}
