import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  translationChanges,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ErasureHoldItem } from '../data-access/erasure.models';
import { studentOf } from '../ui/erasure-ui';
import { holdLifter } from '../ui/lift-hold';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe } from '../ui/student-ui';

/** The holds that stand. One is placed on the file of the student, or on the list of ended periods. */
@Component({
  selector: 'app-holds-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    StudentNamePipe,
    DataTable,
    EmptyState,
    LoadFailed,
    StatusTag,
    MatButton,
    TextLangDirective,
  ],
  template: `
    @if (holds.failed()) {
      <app-load-failed (retry)="holds.reload()" />
    } @else {
      <app-data-table
        [name]="'students.erasure.tabs.holds' | transloco"
        [columns]="columns()"
        [items]="holds.value() ?? []"
        [loading]="holds.loading()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @let h = asHold(row);
          @switch (column.field) {
            @case ('student') {
              <div class="lines">
                <a [routerLink]="['/students', h.studentId]"
                  ><bdi>{{ studentOf(h) | studentName }}</bdi></a
                >
                <bdi dir="ltr" class="mono">{{ h.studentNumber }}</bdi>
              </div>
            }
            @case ('status') {
              <app-status-tag [status]="h.studentStatus" />
            }
            @case ('reason') {
              <div class="lines">
                <span>{{ 'students.erasure.hold.reasons.' + h.reason | transloco }}</span>
                @if (h.note) {
                  <bdi class="muted">{{ h.note }}</bdi>
                }
              </div>
            }
            @case ('since') {
              <div class="lines">
                <bdi class="day">{{ h.placedAt | appDate }}</bdi>
                @if (h.placedByName) {
                  <bdi class="muted">{{ h | personName: 'placedBy' }}</bdi>
                }
              </div>
            }
            @case ('actions') {
              <button
                matButton="outlined"
                type="button"
                [attr.aria-label]="
                  'students.erasure.hold.liftNamed'
                    | transloco: { name: studentOf(h) | studentName }
                "
                (click)="lift(h)"
              >
                {{ 'students.erasure.hold.lift' | transloco }}
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'students.erasure.hold.empty' | transloco" />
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
    /* A day and the text of a button stay on one line. */
    .day,
    button {
      white-space: nowrap;
    }
  `,
})
export class HoldsTab {
  private readonly api = inject(ErasureApi);
  private readonly liftHold = holdLifter();
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly holds = Loaded.now(() => this.api.holds());
  protected readonly studentOf = studentOf;

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'student', header: t('students.erasure.list.student') },
      { field: 'status', header: t('students.fields.status'), width: '8rem' },
      { field: 'reason', header: t('students.erasure.hold.reason') },
      { field: 'since', header: t('students.erasure.hold.since') },
      { field: 'actions', header: t('common.actions'), numeric: true },
    ];
  });

  protected asHold(row: unknown): ErasureHoldItem {
    return row as ErasureHoldItem;
  }

  protected async lift(h: ErasureHoldItem): Promise<void> {
    const student = { id: h.studentId, branchId: h.branchId };
    if (await this.liftHold(student, h.studentNameAr, h.studentNameEn)) this.holds.reload();
  }
}
