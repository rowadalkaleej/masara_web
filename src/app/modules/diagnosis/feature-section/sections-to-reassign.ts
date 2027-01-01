import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, startWith, switchMap } from 'rxjs';
import { SectionToReassign } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { DxNamePipe, diagnosisErrorKey } from '../ui/diagnosis-ui';
import { openReassign } from './reassign-section-dialog';

/** The unsigned sections whose assignee left the care team. A Supervisor gives each to someone else. */
@Component({
  selector: 'app-sections-to-reassign',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    LocalNamePipe,
    DxNamePipe,
    MatIconButton,
    MatIcon,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.sections.toReassign.title' | transloco"
      [subtitle]="'diagnosis.sections.toReassign.subtitle' | transloco"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (failed()) {
      <app-load-failed (retry)="again.next(null)" />
    } @else {
      <app-data-table
        [name]="'diagnosis.sections.toReassign.title' | transloco"
        dataKey="sectionId"
        [columns]="columns()"
        [items]="sections()"
        [totalCount]="sections().length"
        [paginated]="false"
        [pageSize]="sections().length || 10"
        [loading]="loading()"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('discipline') {
              <a [routerLink]="['/diagnosis/sections', row.sectionId]"
                ><bdi>{{ row.discipline | localName }}</bdi></a
              >
            }
            @case ('student') {
              <bdi>{{ row.student | dxName }}</bdi> ·
              <bdi dir="ltr">{{ row.student.studentNumber }}</bdi>
            }
            @case ('formerAssignee') {
              <bdi>{{ row.formerAssignee | dxName }}</bdi>
            }
            @case ('actions') {
              <button matIconButton type="button" (click)="reassign(row)">
                <mat-icon svgIcon="assignment_ind" />
                <span class="cdk-visually-hidden"
                  >{{ 'diagnosis.sections.toReassign.action' | transloco }}
                  {{ row.discipline | localName }} · {{ row.student | dxName }}</span
                >
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'diagnosis.sections.toReassign.empty' | transloco" />
      </app-data-table>
    }
  `,
})
export class SectionsToReassign {
  private readonly api = inject(SectionsApi);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly sections = signal<SectionToReassign[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Loads the list again. The value is the message to keep on the page. */
  protected readonly again = new Subject<string | null>();

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.language.code();
    this.translations();
    const column = (field: string, key: string, width?: string): DataTableColumn => ({
      field,
      header: this.transloco.translate(key),
      width,
    });
    return [
      column('discipline', 'diagnosis.sections.discipline'),
      column('student', 'diagnosis.student.title'),
      column('formerAssignee', 'diagnosis.sections.toReassign.former'),
      { ...column('actions', 'common.actions', '5rem'), numeric: true },
    ];
  });

  constructor() {
    this.again
      .pipe(
        startWith(null),
        switchMap((message) => {
          this.error.set(message);
          this.loading.set(true);
          this.failed.set(false);
          return this.api.toReassign().pipe(
            catchError(() => {
              this.loading.set(false);
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((sections) => {
        this.loading.set(false);
        this.sections.set(sections);
      });
  }

  protected reassign(section: SectionToReassign): void {
    openReassign(this.dialog, {
      sectionId: section.sectionId,
      diagnosisId: section.educationalDiagnosisId,
    }).subscribe((result) => {
      if ('error' in result) {
        this.again.next(diagnosisErrorKey(result.error));
        return;
      }
      this.again.next(null);
      this.notifications.success('diagnosis.sections.give.done');
    });
  }
}
