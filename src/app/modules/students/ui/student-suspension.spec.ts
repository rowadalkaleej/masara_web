import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { StudentDetails, StudentStatus } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { BASE, hands, setUp } from '../feature-erasure/testing';
import { StudentFile } from '../feature-students/student-file';

const T = 'students.suspension';
/** What the menu has for who manages the file. */
const MANAGE = ['students.file.status', 'students.file.photo'];
const standing = {
  id: 'x2',
  reason: 'Waiting for the family',
  suspendedAt: '2026-12-27T08:00:00Z',
  suspendedByName: 'Sara',
  suspendedByNameEn: null,
  endedAt: null,
  endedByName: null,
  endedByNameEn: null,
};
const over = {
  id: 'x1',
  reason: 'An older reason',
  suspendedAt: '2026-10-01T08:00:00Z',
  suspendedByName: 'Sara',
  suspendedByNameEn: null,
  endedAt: '2026-10-05T08:00:00Z',
  endedByName: 'Ahmed',
  endedByNameEn: null,
};

describe('suspending on the student file', () => {
  /** The file of a student with this status, with all that it reads answered. */
  async function open(
    status: StudentStatus,
    permissions: readonly string[] = [SP.studentsManage, SP.studentsSuspend],
    suspensions: object[] = status === 'Suspended' ? [standing, over] : [],
  ) {
    const { http, asked } = await setUp({ permissions });
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    const el = fixture.nativeElement as HTMLElement;
    const on = hands(
      http,
      () => el,
      () => fixture.detectChanges(),
    );
    /** Answers all reads of the file, as it is by now. */
    const read = async (now: StudentStatus, suspensions: object[] = []) => {
      await on.settle();
      const student = {
        id: 's1',
        studentNumber: 'RA-1',
        branchId: 'ruh',
        fullNameAr: 'سالم خالد',
        fullNameEn: 'Salem Khaled',
        status: now,
        idType: 'NationalId',
        idNumber: '1',
        dateOfBirth: '2016-03-10',
        hasPhoto: false,
        address: {},
        passport: {},
        social: {},
        noor: {},
        previousSchools: [],
      } as unknown as StudentDetails;
      for (const r of http.match((q) => q.method === 'GET')) {
        r.flush(r.request.url === `${BASE}/s1` ? student : []);
      }
      await on.settle();
      for (const r of http.match(`${BASE}/s1/suspensions`)) r.flush(suspensions);
      await on.settle();
    };
    await read(status, suspensions);
    return { ...on, el, http, asked, read };
  }

  it('suspends an active student with a reason, and shows it with who and when', async () => {
    const { el, choose, offered, submit, type, sent, read, dialog, http } = await open('Active');
    expect(await offered()).toEqual([...MANAGE, `${T}.action`]);
    await choose(`${T}.action`);
    expect(dialog().textContent).toContain(`${T}.text`);
    await submit();
    await type('#suspension-reason', '   ');
    await submit();
    http.expectNone(`${BASE}/s1/suspension`);

    await type('#suspension-reason', ' Waiting for the family ');
    await submit();
    const request = await sent(`${BASE}/s1/suspension`);
    expect(request.request.body).toEqual({ reason: 'Waiting for the family' });
    request.flush({});
    await read('Suspended', [standing, over]);

    expect(el.querySelector('.meta')!.textContent).toContain('students.statuses.Suspended');
    const notice = el.querySelector('app-suspensions')!;
    expect(notice.textContent).toContain(`${T}.notice`);
    expect(notice.querySelector('.reason bdi')!.textContent).toBe('Waiting for the family');
    expect(notice.textContent).toContain('Sara');
    expect(notice.textContent).toContain('27/12/2026');
    // What is over is in the history.
    expect(notice.textContent).not.toContain('An older reason');
  });

  it('says of who set and who lifted it that the name is not available when the reader may not know, and nothing when nobody did', async () => {
    const hidden = {
      ...over,
      suspendedByName: null,
      suspendedByNameEn: null,
      endedByName: null,
      endedByNameEn: null,
    };
    const { el } = await open(
      'Suspended',
      [SP.auditView],
      [
        { ...standing, suspendedByName: null, suspendedByNameEn: null, isSuspendedByHidden: true },
        { ...hidden, isEndedByHidden: true },
      ],
    );
    const who = (list: Element) =>
      [...list.querySelectorAll('.muted')].map((p) =>
        p.textContent.includes('audit.nameUnavailable'),
      );
    expect(who(el.querySelector('app-suspensions')!)).toEqual([true]);

    [...el.querySelectorAll<HTMLElement>('[role=tab]')]
      .find((tab) => tab.textContent.includes('students.tabs.history'))!
      .click();
    await vi.waitFor(() => expect(el.querySelectorAll('app-suspensions')).toHaveLength(2));
    expect(who([...el.querySelectorAll('app-suspensions')].at(-1)!)).toEqual([true, false, true]);
  });

  it('lifts it after a question', async () => {
    const { el, choose, offered, sent, read, asked } = await open('Suspended');
    expect(await offered()).toEqual([...MANAGE, `${T}.lift`]);
    await choose(`${T}.lift`);
    expect(asked).toHaveLength(1);
    (await sent(`${BASE}/s1/suspension/lift`)).flush({});
    await read('Active');
    expect(await offered()).toEqual([...MANAGE, `${T}.action`]);
    expect(el.querySelector('app-suspensions')).toBeNull();
  });

  it('is still there once the student left, and is lifted then too', async () => {
    const { el, choose, sent, asked } = await open('Withdrawn', undefined, [standing]);
    expect(el.querySelector('app-suspensions')!.textContent).toContain('Waiting for the family');
    await choose(`${T}.lift`);
    expect(asked[0].messageKey).toBe(`${T}.liftMessageLeft`);
    await sent(`${BASE}/s1/suspension/lift`);
  });

  it('says that lifting failed, also without a reason of its own', async () => {
    const { choose, sent, settle } = await open('Suspended');
    await choose(`${T}.lift`);
    (await sent(`${BASE}/s1/suspension/lift`)).flush(null, { status: 500, statusText: '' });
    await settle();
    const told = TestBed.inject(NotificationService).notifications();
    expect(told.map((n) => n.messageKey)).toContain('errors.unavailable');
    expect(told.map((n) => n.messageKey)).not.toContain(`${T}.lifted`);
  });

  it('says in the dialog why the API refused', async () => {
    const { choose, type, submit, sent, settle, dialog } = await open('Active');
    await choose(`${T}.action`);
    await type('#suspension-reason', 'x');
    await submit();
    (await sent(`${BASE}/s1/suspension`)).flush(
      { code: 'students.suspension.already_suspended', title: '' },
      { status: 409, statusText: '' },
    );
    await settle();
    expect(dialog().textContent).toContain('students.errors.suspension.already_suspended');
  });

  it('offers neither to who only manages the file, who still reads the reason', async () => {
    const active = await open('Active', [SP.studentsManage]);
    expect(await active.offered()).toEqual(MANAGE);
    TestBed.resetTestingModule();
    const suspended = await open('Suspended', [SP.studentsManage]);
    expect(await suspended.offered()).toEqual(MANAGE);
    expect(suspended.el.textContent).toContain('Waiting for the family');
  });

  it('is not suspended before the student is active, and not by the menu of the statuses', async () => {
    const { choose, offered, settle } = await open('Applicant');
    expect(await offered()).toEqual(MANAGE);
    await choose('students.file.status');
    expect(menu()).toEqual(['Applicant', 'Active', 'Withdrawn', 'Transferred', 'Graduated']);
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
    TestBed.resetTestingModule();

    // A suspended student only leaves by the menu.
    const suspended = await open('Suspended');
    await suspended.choose('students.file.status');
    expect(menu()).toEqual(['Withdrawn', 'Transferred', 'Graduated']);
  });

  it('has every suspension in the history of the student', async () => {
    const { el, http, settle } = await open('Suspended', [SP.auditView]);
    const history = [...el.querySelectorAll<HTMLElement>('[role=tab]')].find((t) =>
      t.textContent!.includes('students.tabs.history'),
    )!;
    history.click();
    await settle();
    // The page has read them already.
    http.expectNone(`${BASE}/s1/suspensions`);
    const all = el.querySelector('mat-tab-body app-suspensions')!;
    expect(all.querySelectorAll('li')).toHaveLength(2);
    expect(all.textContent).toContain('An older reason');
    expect(all.textContent).toContain(`${T}.ended`);
    expect(all.textContent).toContain('Ahmed');
  });

  /** The statuses, in the menu that opened last. */
  const menu = () =>
    [
      ...[...document.querySelectorAll('[role=menu]')].at(-1)!.querySelectorAll('[role=menuitem]'),
    ].map((i) => i.textContent!.trim().replace('students.statuses.', ''));
});
