import { HttpTestingController } from '@angular/common/http/testing';
import { ApplicationRef, Type, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { LanguageService } from '@core';
import { Loaded } from '@shared';
import { ifAllowed } from './data-access/answer';
import { SP } from './data-access/permissions';
import { StudentsApi } from './data-access/students.api';
import { MyChild, MyChildren } from './feature-my-children/my-children';
import { ParentDetailsPage } from './feature-parents/parents';
import { FileEnrolment, FileFamily, FileRelations } from './feature-students/file-tabs';
import { StudentFile } from './feature-students/student-file';
import { openPart, typeIn } from './testing';
import { GuardianDialog, GuardianDialogData } from './ui/guardian-dialog';

const branch = { branchNameAr: 'فرع جدة', branchNameEn: 'Jeddah Branch' };
const grade = { gradeNameAr: 'الأول', gradeNameEn: 'First' };
const sibling = {
  ...{ studentId: 's2', fullNameAr: 'فهد', fullNameEn: null, relation: 'Brother' },
  ...{ source: 'SameFamily', isLimited: false, studentNumber: 'RA-2', status: 'Active' },
  ...branch,
  ...grade,
};
const enrolment = { id: 'e1', studentId: 's1', status: 'Enrolled', ...branch, ...grade };
const student = {
  ...{ id: 's1', studentNumber: 'RA-1', branchId: 'ruh', status: 'Active', version: 1 },
  ...{ fullNameAr: 'سالم', fullNameEn: null, nameAr: {}, nameEn: null, address: {} },
  ...{ passport: {}, social: {}, noor: {}, previousSchools: [], dateOfBirth: '2016-03-10' },
};
const parent = { id: 'u1', fullName: 'خالد', email: 'k@parents.test', person: {} };

/** What the API answers; everything else is empty. */
const ANSWERS: Record<string, unknown> = {
  '/students/s1': student,
  '/students/s1/relations': { guardians: [], family: null, siblings: [sibling] },
  '/students/s1/enrolments': [enrolment],
  '/students/my-children': [{ ...sibling, hasPhoto: false }],
  '/students/my-children/s1': {
    ...{ student, guardians: [], siblings: [], enrolments: [enrolment], family: null },
  },
  '/students/branches/ruh/parents/u1': { parent, children: [sibling] },
  '/students/branches/ruh/parents/find': parent,
};

describe('the branch of a student is named in the language of the app', () => {
  /** Answers until nothing is asked any more. */
  async function answerAll(): Promise<void> {
    const http = TestBed.inject(HttpTestingController);
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    for (let open = http.match(() => true); open.length; open = http.match(() => true)) {
      for (const r of open) {
        if (!r.cancelled) r.flush(ANSWERS[r.request.url.replace('/api/v1', '')] ?? []);
      }
      await settle();
    }
  }

  async function expectBoth(el: Element): Promise<void> {
    for (const [language, shown, other] of [
      ['ar', branch.branchNameAr, branch.branchNameEn],
      ['en', branch.branchNameEn, branch.branchNameAr],
    ] as const) {
      void TestBed.inject(LanguageService).use(language);
      await answerAll();
      expect(el.textContent).toContain(shown);
      expect(el.textContent).not.toContain(other);
    }
  }

  const relations = () => {
    const api = inject(StudentsApi);
    return { student, relations: Loaded.now(() => ifAllowed(api.relations('s1'))) };
  };
  const places: [string, Type<unknown>, () => Record<string, unknown>][] = [
    ['beside the name in the file', StudentFile, () => ({ id: 's1' })],
    ['at a sibling in the family tab', FileFamily, relations],
    ['at a sibling in the relations tab', FileRelations, relations],
    ['at an enrolment', FileEnrolment, () => ({ student, loading: false })],
    ['at a child of a parent', ParentDetailsPage, () => ({ id: 'u1' })],
    ['in the list of a guardian', MyChildren, () => ({})],
    ['at an enrolment that a guardian reads', MyChild, () => ({ id: 's1' })],
  ];

  it.each(places)('%s', async (_, part, inputs) => {
    const { el } = await openPart(part, Object.values(SP), inputs);
    await answerAll();
    // The enrolments of a child are on a tab.
    for (const tab of el.querySelectorAll<HTMLElement>('[role=tab]')) {
      if (tab.textContent.includes('students.tabs.enrolment')) tab.click();
    }
    await answerAll();
    await expectBoth(el);
  });

  it('at the children of a guardian who is found by their ID number', async () => {
    await openPart(FileEnrolment, [], () => ({ student, loading: false }));
    const data: GuardianDialogData = {
      branchId: 'ruh',
      linkedUserIds: [],
      save: () => {
        throw new Error('Nothing is saved here.');
      },
    };
    TestBed.inject(MatDialog).open(GuardianDialog, { data });
    await answerAll();
    const dialog = document.querySelector('app-guardian-dialog')!;
    await typeIn(dialog.querySelector('input')!.id, '1012345678');
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent.includes('students.guardians.findButton'))!
      .click();
    await answerAll();
    await expectBoth(dialog);
  });
});
