import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService } from '@core';
import { NEVER } from 'rxjs';
import { conversationsRoutes } from './conversations.routes';
import { ConversationsApi } from './data-access/conversations.api';
import { LiveConnection } from './data-access/live-connection';
import { ConversationAudit } from './feature-audit/conversation-audit';
import { AddedConversations } from './feature-added-conversations/added-conversations';
import { ConversationPage } from './feature-conversation/conversation';

describe('conversations routes', () => {
  function setUp() {
    const conversation = vi.fn(() => NEVER);
    const audit = vi.fn(() => NEVER);
    const added = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, 'conversations/en': {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'conversations', children: conversationsRoutes },
            { path: 'forbidden', children: [] },
          ],
          withComponentInputBinding(),
        ),
        { provide: ConversationsApi, useValue: { conversation, audit, added } },
        { provide: LiveConnection, useValue: { events: () => NEVER, problem: () => null } },
        {
          provide: AuthService,
          useValue: {
            hasPermission: () => false,
            permissions: () => new Set(),
            isAuthenticated: () => false,
            isGuardian: () => false,
            portal: () => null,
            hasBothPortals: () => false,
            user: () => null,
          },
        },
        {
          provide: BranchContextService,
          useValue: { activeBranch: () => null, activeBranchId: () => null },
        },
      ],
    });
    return { conversation, audit, added };
  }

  it('opens the conversation a notification links to, whatever permissions the user holds', async () => {
    const { conversation } = setUp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/conversations/c1', ConversationPage);
    expect(conversation).toHaveBeenCalledWith('c1');
  });

  it("opens a conversation's audit, leaving it to the API to refuse", async () => {
    const { audit } = setUp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/conversations/c1/audit', ConversationAudit);
    expect(audit).toHaveBeenCalledWith('c1');
  });

  it('opens the conversations one was added to, whatever permissions the user holds', async () => {
    const { added } = setUp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/conversations/added?page=2', AddedConversations);
    expect(added).toHaveBeenCalledWith({ page: 2, pageSize: 20 });
  });

  it.each([
    '/conversations',
    '/conversations/ask',
    '/conversations/inbox',
    '/conversations/new',
    '/conversations/activity-request',
  ])('refuses %s without its permission', async (url) => {
    setUp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe('/forbidden');
  });
});
