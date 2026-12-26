import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationList, ConversationsLoad } from '../ui/conversation-list';

/** A guardian's conversations about their own children. */
@Component({
  selector: 'app-my-conversations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButton, TranslocoPipe, PageHeader, ConversationList],
  template: `
    <app-page-header
      [title]="'conversations.mine.title' | transloco"
      [subtitle]="'conversations.mine.subtitle' | transloco"
    >
      <div actions>
        <a matButton="filled" routerLink="/conversations/ask">{{
          'conversations.ask.title' | transloco
        }}</a>
      </div>
    </app-page-header>
    <app-conversation-list
      [load]="load"
      [page]="page()"
      reader="guardian"
      [empty]="'conversations.mine.empty' | transloco"
    />
  `,
})
export class MyConversations {
  private readonly api = inject(ConversationsApi);
  /** Query parameter (component input binding). */
  readonly page = input(1, {
    transform: (page: string | undefined) => Math.max(1, Number(page) || 1),
  });
  protected readonly load: ConversationsLoad = (query, quiet) =>
    quiet ? this.api.mine(query, true) : this.api.mine(query);
}
