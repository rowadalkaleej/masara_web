import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { Loaded } from '@shared';
import { Subject } from 'rxjs';
import { ifAllowed } from '../data-access/answer';
import { GuardianItem, StudentDetails, StudentRelations } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentPermissions } from '../ui/student-permissions';
import { FileFamily } from './file-tabs';

const khalid = {
  userId: 'g1',
  relation: 'Father',
  hasAccess: true,
  isAlive: true,
  parent: { fullName: 'خالد' },
} as unknown as GuardianItem;
const none: StudentRelations = { guardians: [], family: null, siblings: [] };
const unavailable = { status: 503, code: 'unexpected' };

describe('the family of a student', () => {
  /** For somebody who may do nothing in the branch they work in, unless `may` says so. */
  async function open(may = true) {
    const guardians: Subject<GuardianItem[]>[] = [];
    const relations: Subject<StudentRelations>[] = [];
    const next = <T>(answers: Subject<T>[]) => {
      const answer = new Subject<T>();
      answers.push(answer);
      return answer;
    };
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTheme(),
        { provide: StudentPermissions, useValue: { has: () => may } },
        { provide: StudentsApi, useValue: { guardians: () => next(guardians) } },
      ],
    });
    const fixture = TestBed.createComponent(FileFamily);
    const read = TestBed.runInInjectionContext(() => Loaded.now(() => ifAllowed(next(relations))));
    fixture.componentRef.setInput('relations', read);
    const show = async (student: Partial<StudentDetails>) => {
      fixture.componentRef.setInput('student', student);
      await fixture.whenStable();
    };
    await show({ id: 's1' });
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      guardians,
      relations,
      show,
      settle: () => fixture.whenStable(),
      card: (title: string) =>
        [...el.querySelectorAll('section')].find((s) =>
          s.querySelector('h2')!.textContent.includes(title),
        )!,
    };
  }

  it('says that the guardians load, and offers to add one only once they are known', async () => {
    const { card, guardians, settle } = await open();
    const shown = card('students.tabs.guardians');
    expect(shown.querySelector('app-skeleton')).not.toBeNull();
    expect(shown.textContent).not.toContain('students.guardians.none');
    expect(shown.textContent).not.toContain('students.guardians.add');
    guardians[0].next([]);
    await settle();
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).toContain('students.guardians.none');
    expect(shown.textContent).toContain('students.guardians.add');
  });

  it('says that the guardians could not be read, offers nothing on them, and tries again', async () => {
    const { card, guardians, settle } = await open();
    guardians[0].error(unavailable);
    await settle();
    const shown = card('students.tabs.guardians');
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).not.toContain('students.guardians.none');
    expect(shown.textContent).not.toContain('students.guardians.add');
    shown.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    guardians[1].next([khalid]);
    await settle();
    expect(shown.textContent).toContain('خالد');
    expect(shown.querySelector('app-load-failed')).toBeNull();
  });

  it('says that the brothers and sisters load, and says "none" only once it is known', async () => {
    const { card, relations, settle } = await open();
    const shown = card('students.tabs.siblings');
    expect(shown.querySelector('app-skeleton')).not.toBeNull();
    expect(shown.textContent).not.toContain('students.siblings.none');
    relations[0].next(none);
    await settle();
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).toContain('students.siblings.none');
  });

  it('says that the family could not be read, and tries again', async () => {
    const { el, guardians, relations, settle } = await open();
    guardians[0].next([khalid]);
    relations[0].error(unavailable);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    expect(el.textContent).toContain('خالد');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    relations[1].next(none);
    await settle();
    expect(el.textContent).toContain('students.siblings.none');
  });

  it.each([403, 404])(
    'shows only the guardians to who may not see the relations: %i',
    async (status) => {
      const { el, guardians, relations, settle } = await open();
      guardians[0].next([khalid]);
      relations[0].error({ status, code: 'x' });
      await settle();
      expect(el.textContent).toContain('خالد');
      expect(el.querySelector('app-skeleton, app-load-failed')).toBeNull();
      expect(el.textContent).not.toContain('students.tabs.siblings');
    },
  );

  it('shows the brothers and sisters to who has other roles in the branch of the student', async () => {
    const { card, relations, settle } = await open(false);
    relations[0].next(none);
    await settle();
    expect(card('students.tabs.siblings').textContent).toContain('students.siblings.none');
  });

  it('keeps the family while it is read again after a change, but not for another student', async () => {
    const { el, card, guardians, show } = await open();
    guardians[0].next([khalid]);
    await show({ id: 's1', status: 'Withdrawn' });
    expect(guardians).toHaveLength(2);
    expect(el.textContent).toContain('خالد');
    await show({ id: 's2' });
    expect(el.textContent).not.toContain('خالد');
    expect(card('students.tabs.guardians').querySelector('app-skeleton')).not.toBeNull();
  });
});
