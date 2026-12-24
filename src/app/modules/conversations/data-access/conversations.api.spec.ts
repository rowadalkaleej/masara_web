import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '@core';
import { ConversationsApi } from './conversations.api';

describe('ConversationsApi', () => {
  function setUp() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    return { api: TestBed.inject(ConversationsApi), http: TestBed.inject(HttpTestingController) };
  }

  it('posts a question and a reply as the API expects them', () => {
    const { api, http } = setUp();
    api.ask({ studentId: 's1', title: 'T', message: 'M' }).subscribe();
    const question = http.expectOne('/api/v1/conversations/questions').request;
    expect(question.method).toBe('POST');
    expect(question.body).toEqual({ studentId: 's1', title: 'T', message: 'M' });

    api.reply('c1', 'Hello').subscribe();
    const reply = http.expectOne('/api/v1/conversations/c1/messages').request;
    expect(reply.method).toBe('POST');
    expect(reply.body).toEqual({ text: 'Hello' });
  });

  it('reads the lists by page, a conversation, and who the user is', () => {
    const { api, http } = setUp();
    api.mine({ page: 2, pageSize: 20 }).subscribe();
    api.branchInbox('ruh', { page: 1, pageSize: 50 }).subscribe();
    api.conversation('c1').subscribe();
    api.myChildren().subscribe();
    api.mySpecialEducationScope().subscribe();

    http.expectOne('/api/v1/conversations/mine?page=2&pageSize=20');
    http.expectOne('/api/v1/conversations/branches/ruh/inbox?page=1&pageSize=50');
    http.expectOne('/api/v1/conversations/c1');
    http.expectOne('/api/v1/students/my-children');
    http.expectOne('/api/v1/identity/me/special-education-scope');
    http.verify();
  });
});
