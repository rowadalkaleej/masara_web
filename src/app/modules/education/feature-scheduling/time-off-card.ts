import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  Loaded,
  LocalNamePipe,
  focusAfterRemoval,
  localName,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { Observable, map } from 'rxjs';
import { SchedulingApi } from '../data-access/scheduling.api';
import { TimeOffKind } from '../data-access/time-off';
import { DayPipe } from '../ui/day';
import { isolate, schedulingErrorKey } from '../ui/scheduling-forms';
import { SettingsCard } from '../ui/settings-card';

/** A Day off by its name, or an absence by the person's. */
interface TimeOffRow {
  id: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
}

/** Like `isolate`, for a date, which is always left to right. */
const isolateDate = (text: string) => `\u2066${text}\u2069`;

/** The days off or the absences of a branch, by date, each of which can be removed. */
@Component({
  selector: 'app-time-off-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    DayPipe,
    SettingsCard,
    DataTable,
    EmptyState,
    MatIconButton,
    MatIcon,
    TextLangDirective,
  ],
  providers: [DayPipe],
  template: `
    <app-settings-card
      [title]="text('title') | transloco"
      [failed]="rows.failed()"
      [failedText]="text('failed') | transloco"
      (retry)="rows.reload()"
    >
      <app-data-table
        [name]="text('title') | transloco"
        [columns]="columns()"
        [items]="rows.value() ?? []"
        [loading]="rows.loading()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              <bdi>{{ row | localName }}</bdi>
            }
            @case ('startDate') {
              <bdi>{{ row.startDate | day }}</bdi>
            }
            @case ('endDate') {
              <bdi>{{ row.endDate | day }}</bdi>
            }
            @case ('actions') {
              <button
                matIconButton
                type="button"
                data-removes
                [attr.aria-label]="
                  text('removeNamed')
                    | transloco: { name: row | localName, from: row.startDate | day }
                "
                (click)="remove(row)"
              >
                <mat-icon svgIcon="delete" />
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="text('empty') | transloco" />
      </app-data-table>
    </app-settings-card>
  `,
})
export class TimeOffCard implements OnInit {
  private readonly api = inject(SchedulingApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly language = inject(LanguageService);
  private readonly day = inject(DayPipe);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly branchId = input.required<string>();
  readonly kind = input.required<TimeOffKind>();

  protected readonly rows = new Loaded<TimeOffRow[]>(() => this.read());
  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t(this.text('name')) },
      { field: 'startDate', header: t('education.scheduling.timeOff.from'), width: '10rem' },
      { field: 'endDate', header: t('education.scheduling.timeOff.to'), width: '10rem' },
      { field: 'actions', header: t('common.actions'), width: '6rem', numeric: true },
    ];
  });

  constructor() {
    focusAfterRemoval(() => this.rows.value());
  }

  ngOnInit(): void {
    this.rows.reload();
  }

  /** Reads the list again, after one was added. */
  reload(): void {
    this.rows.reload();
  }

  protected text(key: string): string {
    return `education.scheduling.${this.kind()}.${key}`;
  }

  protected async remove(row: TimeOffRow): Promise<void> {
    const branchId = this.branchId();
    const ok = await this.confirm.ask({
      titleKey: this.text('remove'),
      // With its days: one person can have several absences.
      messageKey: this.text(row.startDate === row.endDate ? 'removeMessage' : 'removeRangeMessage'),
      params: {
        name: isolate(localName(this.language.code(), row.nameAr, row.nameEn)),
        from: isolateDate(this.day.transform(row.startDate)),
        to: isolateDate(this.day.transform(row.endDate)),
      },
      acceptKey: 'common.remove',
      danger: true,
    });
    if (!ok) return;
    (this.kind() === 'daysOff'
      ? this.api.removeDayOff(branchId, row.id)
      : this.api.removeAbsence(branchId, row.id)
    ).subscribe({
      next: () => {
        this.notifications.success(this.text('removed'));
        this.rows.reload();
      },
      error: (e: ApiError) => {
        const key = schedulingErrorKey(e);
        if (key) this.notifications.error(key, e.args);
        this.rows.reload();
      },
    });
  }

  private read(): Observable<TimeOffRow[]> {
    return this.kind() === 'daysOff'
      ? this.api
          .daysOff(this.branchId())
          .pipe(map((days) => days.map((d) => ({ ...d, nameAr: d.name, nameEn: d.name }))))
      : this.api.absences(this.branchId()).pipe(
          map((absences) =>
            absences.map((a) => ({
              ...a,
              nameAr: a.teacherName,
              nameEn: a.teacherNameEn || a.teacherName,
            })),
          ),
        );
  }
}
