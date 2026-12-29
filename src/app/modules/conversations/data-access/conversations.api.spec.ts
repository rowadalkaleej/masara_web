import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, SKIP_ERROR_TOAST } from '@core';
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

  it('asks whether a Supervisor can write to the guardians, and posts what they write', () => {
    const { api, http } = setUp();
    const url = '/api/v1/conversations/questions/to-guardians';
    const question = { studentId: 's1', title: 'T', message: 'M' };
    api.studentToWriteAbout('s1').subscribe();
    const asked = http.expectOne(`${url}?studentId=s1`).request;
    expect(asked.method).toBe('GET');

    api.start(question).subscribe();
    const sent = http.expectOne(url).request;
    expect([sent.method, sent.body]).toEqual(['POST', question]);
    for (const request of [asked, sent]) expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);

    const photo = new File(['a'], 'photo.png', { type: 'image/png' });
    api.start(question, [photo]).subscribe();
    const form = http.expectOne(url).request.body as FormData;
    expect([form.get('studentId'), (form.get('files') as File).name]).toEqual(['s1', 'photo.png']);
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

  it('adds, changes and removes a care team member, and lists the conversations one was added to', () => {
    const { api, http } = setUp();
    api.added({ page: 2, pageSize: 20 }).subscribe();
    api.memberCandidates('c1').subscribe();
    api.addMember('c1', 'u5', 'Read').subscribe();
    api.setMemberPermission('c1', 'u5', 'ReadAndWrite').subscribe();
    api.removeMember('c1', 'u5').subscribe();

    http.expectOne('/api/v1/conversations/added?page=2&pageSize=20');
    http.expectOne('/api/v1/conversations/c1/members/candidates');
    const add = http.expectOne('/api/v1/conversations/c1/members').request;
    expect([add.method, add.body]).toEqual(['POST', { userId: 'u5', permission: 'Read' }]);
    const change = http.expectOne('/api/v1/conversations/c1/members/u5').request;
    expect([change.method, change.body]).toEqual(['PUT', { permission: 'ReadAndWrite' }]);
    expect(http.expectOne('/api/v1/conversations/c1/members/u5/remove').request.method).toBe(
      'POST',
    );
    http.verify();
  });

  it('marks an activity done with its note alone, or as a form with the photo', () => {
    const { api, http } = setUp();
    const photo = new File(['a'], 'photo.png', { type: 'image/png' });
    const url = '/api/v1/conversations/c1/activities/a1/done';

    api.markDone('c1', 'a1', '', []).subscribe();
    expect(http.expectOne(url).request.body).toEqual({ note: '' });
    api.markDone('c1', 'a1', 'Twice', [photo]).subscribe();
    const form = http.expectOne(url).request.body as FormData;
    expect([form.get('note'), (form.get('files') as File).name]).toEqual(['Twice', 'photo.png']);
    // The API refuses any other field.
    expect([...form.keys()]).toEqual(['note', 'files']);
  });

  it('posts a form only when there are files, leaving out a text that is empty', () => {
    const { api, http } = setUp();
    const photo = new File(['a'], 'photo.png', { type: 'image/png' });
    const report = new File(['b'], 'report.pdf', { type: 'application/pdf' });

    api.ask({ studentId: 's1', title: 'T', message: 'M' }, [photo, report]).subscribe();
    const question = http.expectOne('/api/v1/conversations/questions').request.body as FormData;
    expect(question).toBeInstanceOf(FormData);
    expect([question.get('studentId'), question.get('title'), question.get('message')]).toEqual([
      's1',
      'T',
      'M',
    ]);
    expect(question.getAll('files').map((f) => (f as File).name)).toEqual([
      'photo.png',
      'report.pdf',
    ]);

    api.reply('c1', '', [photo]).subscribe();
    const reply = http.expectOne('/api/v1/conversations/c1/messages').request.body as FormData;
    expect(reply).toBeInstanceOf(FormData);
    expect(reply.has('text')).toBe(false);
    expect(reply.getAll('files')).toHaveLength(1);

    api.reply('c1', 'Hello', []).subscribe();
    expect(http.expectOne('/api/v1/conversations/c1/messages').request.body).toEqual({
      text: 'Hello',
    });
  });

  it('edits, deletes and hides a message', () => {
    const { api, http } = setUp();
    api.edit('c1', 'm1', 'Better').subscribe();
    api.delete('c1', 'm1').subscribe();
    api.hide('c1', 'm1').subscribe();

    const edit = http.expectOne('/api/v1/conversations/c1/messages/m1').request;
    expect(edit.method).toBe('PUT');
    expect(edit.body).toEqual({ text: 'Better' });
    for (const action of ['delete', 'hide']) {
      const request = http.expectOne(`/api/v1/conversations/c1/messages/m1/${action}`).request;
      expect(request.method).toBe('POST');
    }
  });

  it('says that the person writes, and up to which message they were shown', () => {
    const { api, http } = setUp();
    api.typing('c1').subscribe();
    api.read('c1', 'm2').subscribe();

    const typing = http.expectOne('/api/v1/conversations/c1/typing').request;
    expect(typing.method).toBe('POST');
    expect(typing.body).toBeNull();
    const read = http.expectOne('/api/v1/conversations/c1/read').request;
    expect(read.method).toBe('POST');
    expect(read.body).toEqual({ messageId: 'm2' });
    for (const request of [typing, read]) expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('raises no toast for a quiet reload, and does for one the person asked for', () => {
    const { api, http } = setUp();
    const page = { page: 1, pageSize: 20 };
    for (const quiet of [true, false]) {
      api.conversation('c1', quiet).subscribe();
      api.mine(page, quiet).subscribe();
      api.branchInbox('ruh', page, quiet).subscribe();
      api.myChildren(quiet).subscribe();
      const requests = http.match(() => true);
      expect(requests).toHaveLength(4);
      for (const { request } of requests) {
        expect(request.context.get(SKIP_ERROR_TOAST)).toBe(quiet);
      }
    }
  });

  it('closes a conversation, leaving it to the page to say why it could not', () => {
    const { api, http } = setUp();
    api.close('c1').subscribe();

    const { request } = http.expectOne('/api/v1/conversations/c1/close');
    expect(request.method).toBe('POST');
    expect(request.body).toBeNull();
    expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('hides a conversation, and moves it to one of the students it can be moved to', () => {
    const { api, http } = setUp();
    api.moveCandidates('c1').subscribe();
    api.hideConversation('c1', 'By mistake').subscribe();
    api.moveConversation('c1', 's2', 'Wrong child').subscribe();

    const candidates = http.expectOne('/api/v1/conversations/c1/move/candidates').request;
    expect(candidates.method).toBe('GET');
    const hide = http.expectOne('/api/v1/conversations/c1/hide').request;
    expect(hide.method).toBe('POST');
    expect(hide.body).toEqual({ reason: 'By mistake' });
    const move = http.expectOne('/api/v1/conversations/c1/move').request;
    expect(move.method).toBe('POST');
    expect(move.body).toEqual({ studentId: 's2', reason: 'Wrong child' });
    for (const request of [candidates, hide, move]) {
      expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    }
  });

  it('reads and sets the response time, where empty is sent as null', () => {
    const { api, http } = setUp();
    api.responseTime().subscribe();
    const read = http.expectOne('/api/v1/conversations/response-time').request;
    expect(read.method).toBe('GET');

    for (const [workingDays, version] of [
      [3, 0],
      [null, 4_294_967_295],
    ] as const) {
      api.setResponseTime(workingDays, version).subscribe();
      const set = http.expectOne(
        (r) => r.method === 'PUT' && r.url === '/api/v1/conversations/response-time',
      );
      expect(set.request.body).toEqual({ workingDays });
      expect(set.request.headers.get('If-Match')).toBe(`"${version}"`);
      expect(set.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      set.flush({ workingDays, version: 1 });
    }
    expect(read.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads a file as a blob, and the audit', () => {
    const { api, http } = setUp();
    api.attachment('c1', 'a1').subscribe();
    api.audit('c1').subscribe();

    const file = http.expectOne('/api/v1/conversations/c1/attachments/a1').request;
    expect(file.responseType).toBe('blob');
    expect(http.expectOne('/api/v1/conversations/c1/audit').request.method).toBe('GET');
  });
});
