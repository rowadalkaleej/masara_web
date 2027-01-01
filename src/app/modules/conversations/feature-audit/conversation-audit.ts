import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import { ApiError, FORBIDDEN_PATH, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { personName } from '@modules/students';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  PageHeader,
  appDateText,
  translationChanges,
  GuardianNamePipe,
  TextLangDirective,
  Sentence,
} from '@shared';
import { EMPTY, catchError, combineLatest, switchMap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationAuditEntry, ConversationStudent } from '../data-access/models';
import { isolated } from '../ui/isolated';
import { showNotFoundOn404 } from '../ui/not-found';

/** What was edited, deleted and hidden in a conversation, which reports were removed from it, and who hid or moved the
 * whole of it, oldest first, with the texts as they were. Read-only. The API decides who may read it. */
@Component({
  selector: 'app-conversation-audit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GuardianNamePipe,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    AppDatePipe,
    MatButton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'conversations.audit.title' | transloco"
      [subtitle]="'conversations.audit.subtitle' | transloco"
      [above]="[
        { labelKey: 'nav.branchInbox', link: '/conversations/inbox' },
        { labelKey: 'conversations.audit.conversation', link: ['/conversations', id()] },
      ]"
    />
    @if (failed()) {
      <div class="card">
        <p>{{ 'conversations.audit.failed' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="retry()">
          {{ 'conversations.retry' | transloco }}
        </button>
      </div>
    } @else {
      <app-data-table
        [name]="'conversations.audit.title' | transloco"
        [columns]="columns()"
        [items]="entries() ?? []"
        [loading]="!entries()"
        [paginated]="false"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('at') {
              <span dir="ltr">{{ row.at | appDate: 'datetime' }}</span>
            }
            @case ('by') {
              <p>
                <bdi>{{ row.by | guardianName }}</bdi>
              </p>
            }
            @case ('action') {
              <!-- A move names two students, and a report its period. -->
              <p [class.text]="row.fromStudent || row.report">
                <app-sentence
                  [key]="'conversations.audit.actions.' + row.action"
                  [params]="{
                    from: studentName(row.fromStudent),
                    to: studentName(row.toStudent),
                    firstDay: day(row.report?.firstDay),
                    lastDay: day(row.report?.lastDay),
                  }"
                />
              </p>
            }
            @case ('files') {
              @for (file of row.fileNames; track $index) {
                <bdi class="file">{{ file }}</bdi>
              } @empty {
                —
              }
            }
            @default {
              <p class="text">
                <bdi>{{ row[column.field] || '—' }}</bdi>
              </p>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'conversations.audit.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    p {
      margin: 0;
      padding-block: 8px;
    }
    .text {
      min-inline-size: 12rem;
      overflow-wrap: anywhere;
    }
    .file {
      display: block;
      overflow-wrap: anywhere;
    }
    .text bdi {
      white-space: pre-wrap;
    }
  `,
})
export class ConversationAudit {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly dateText = appDateText();
  private readonly translations = translationChanges();

  readonly id = input.required<string>();

  /** Null while loading. */
  protected readonly entries = signal<ConversationAuditEntry[] | null>(null);
  protected readonly failed = signal(false);
  private readonly reload = signal(0);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (field: string) => this.transloco.translate(`conversations.audit.fields.${field}`);
    // Only an action on the whole conversation has a reason: without one the column would stay empty.
    const isHistoryActedOn = !!this.entries()?.some((e) => e.reason);
    return [
      { field: 'at', header: t('at'), width: '10rem' },
      { field: 'by', header: t('by'), width: '12rem' },
      { field: 'action', header: t('action'), width: isHistoryActedOn ? '14rem' : '8rem' },
      ...(isHistoryActedOn ? [{ field: 'reason', header: t('reason') }] : []),
      { field: 'oldText', header: t('oldText') },
      { field: 'newText', header: t('newText') },
      { field: 'files', header: t('files'), width: '12rem' },
    ];
  });

  constructor() {
    combineLatest([toObservable(this.id), toObservable(this.reload)])
      .pipe(
        switchMap(([id]) => {
          this.entries.set(null);
          this.failed.set(false);
          return this.api.audit(id).pipe(
            catchError((e: ApiError) => {
              showNotFoundOn404(this.router, e);
              if (e.status === 403) {
                void this.router.navigateByUrl(FORBIDDEN_PATH, { skipLocationChange: true });
              }
              this.failed.set(e.status !== 404 && e.status !== 403);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((entries) => this.entries.set(entries));
  }

  /** The student of a move, which has both; empty for the other actions. */
  protected studentName(student?: ConversationStudent | null): string {
    if (!student) return '';
    return isolated(personName(this.language.code(), student.fullNameAr, student.fullNameEn));
  }

  protected day(value?: string): string {
    return value ? isolated(this.dateText(value)) : '';
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
