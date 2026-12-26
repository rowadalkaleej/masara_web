import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { ConversationPages } from '../data-access/conversation-pages';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationList } from '../ui/conversation-list';

/** The conversations a care team member was added to and is still in. */
@Component({
  selector: 'app-added-conversations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, ConversationList],
  template: `
    <app-page-header
      [title]="'conversations.added.title' | transloco"
      [subtitle]="'conversations.added.subtitle' | transloco"
    />
    <app-conversation-list
      [result]="list.result()"
      [failed]="list.failed()"
      [problem]="list.problem()"
      [page]="page()"
      reader="staff"
      [empty]="'conversations.added.empty' | transloco"
      (pageChange)="list.open($event)"
      (retried)="list.retry()"
      (resumed)="list.resume()"
    />
  `,
})
export class AddedConversations {
  private readonly api = inject(ConversationsApi);
  /** Query parameter (component input binding). */
  readonly page = input(1, {
    transform: (page: string | undefined) => Math.max(1, Number(page) || 1),
  });
  protected readonly list = new ConversationPages(this.page, (query, quiet) =>
    quiet ? this.api.added(query, true) : this.api.added(query),
  );
}
