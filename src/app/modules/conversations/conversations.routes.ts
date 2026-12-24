import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import { CP } from './data-access/permissions';

/**
 * Lazy entry point of the Conversations module. `/conversations/:id` is shared by both sides and is where
 * notifications lead, so it needs a sign-in only: the API answers 404 to anyone who takes no part.
 */
export const conversationsRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('conversations')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard(CP.myChildrenView)],
        loadComponent: () =>
          import('./feature-my-conversations/my-conversations').then((c) => c.MyConversations),
      },
      {
        path: 'ask',
        canMatch: [permissionGuard(CP.myChildrenView)],
        loadComponent: () =>
          import('./feature-my-conversations/ask-question').then((c) => c.AskQuestion),
      },
      {
        path: 'inbox',
        canMatch: [permissionGuard(CP.studentsView)],
        loadComponent: () =>
          import('./feature-branch-inbox/branch-inbox').then((c) => c.BranchInbox),
      },
      {
        // No permission says who may read it: the API refuses the others.
        path: ':id/audit',
        loadComponent: () =>
          import('./feature-audit/conversation-audit').then((c) => c.ConversationAudit),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./feature-conversation/conversation').then((c) => c.ConversationPage),
      },
    ],
  },
];
