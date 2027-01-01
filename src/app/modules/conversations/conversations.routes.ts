import { Routes } from '@angular/router';
import { linkedBranchGuard, moduleTexts, permissionGuard, portalGuard } from '@core';
import { unsavedChangesGuard } from '@shared';
import { CP } from './data-access/permissions';

/**
 * Lazy entry point of the Conversations module. `/conversations/:id` is shared by both sides and is where
 * notifications lead, so it needs a sign-in only: the API answers 404 to anyone who takes no part.
 *
 * The guards of one route all start at once. The portal guard changes the permissions, so it is on a route above the
 * permission guard, which then waits for it.
 */
export const conversationsRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('conversations'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [portalGuard('guardian')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(CP.myChildrenView)],
            title: 'conversations.mine.title',
            loadComponent: () =>
              import('./feature-my-conversations/my-conversations').then((c) => c.MyConversations),
          },
        ],
      },
      {
        path: 'ask',
        canMatch: [portalGuard('guardian')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(CP.myChildrenView)],
            title: 'conversations.ask.title',
            loadComponent: () =>
              import('./feature-my-conversations/ask-question').then((c) => c.AskQuestion),
          },
        ],
      },
      {
        path: 'inbox',
        canMatch: [portalGuard('staff')],
        children: [
          {
            path: '',
            canMatch: [linkedBranchGuard],
            children: [
              {
                path: '',
                canMatch: [permissionGuard(CP.studentsView)],
                title: 'conversations.inbox.title',
                loadComponent: () =>
                  import('./feature-branch-inbox/branch-inbox').then((c) => c.BranchInbox),
              },
            ],
          },
        ],
      },
      {
        path: 'activity-request',
        canMatch: [portalGuard('staff')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(CP.studentsView)],
            canDeactivate: [unsavedChangesGuard],
            title: 'conversations.activityRequest.title',
            loadComponent: () =>
              import('./feature-activity-request/new-activity-request').then(
                (c) => c.NewActivityRequest,
              ),
          },
        ],
      },
      {
        path: 'new',
        canMatch: [portalGuard('staff')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(CP.studentsView)],
            canDeactivate: [unsavedChangesGuard],
            title: 'conversations.start.title',
            loadComponent: () =>
              import('./feature-new-conversation/new-conversation').then((c) => c.NewConversation),
          },
        ],
      },
      {
        // Both sides write about a report, each from its page of the portal they are in.
        path: 'report-discussion',
        canDeactivate: [unsavedChangesGuard],
        title: 'conversations.report.about',
        loadComponent: () =>
          import('./feature-report-discussion/new-report-discussion').then(
            (c) => c.NewReportDiscussion,
          ),
      },
      {
        // No permission: the list is the caller's own, and empty for who was added to no conversation.
        path: 'added',
        canMatch: [portalGuard('staff')],
        title: 'conversations.added.title',
        loadComponent: () =>
          import('./feature-added-conversations/added-conversations').then(
            (c) => c.AddedConversations,
          ),
      },
      {
        // No permission says who may read it: the API refuses the others.
        path: ':id/audit',
        canMatch: [portalGuard('staff')],
        title: 'conversations.audit.title',
        loadComponent: () =>
          import('./feature-audit/conversation-audit').then((c) => c.ConversationAudit),
      },
      {
        path: ':id',
        title: 'conversations.singular',
        loadComponent: () =>
          import('./feature-conversation/conversation').then((c) => c.ConversationPage),
      },
    ],
  },
];
