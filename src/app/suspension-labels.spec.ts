import { TestBed } from '@angular/core/testing';
import { signInError } from '@modules/identity/feature-auth/sign-in/sign-in-error';
import { StudentDetails } from '@modules/students/data-access/models';
import { SP } from '@modules/students/data-access/permissions';
import { hands, setUp } from '@modules/students/feature-erasure/testing';
import { StatusTag } from '@modules/students/ui/status-tag';
import { StudentSuspension, Suspensions } from '@modules/students/ui/student-suspension';
import { studentsErrorKey } from '@modules/students/ui/student-ui';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arIdentity from '../../public/i18n/identity/ar.json';
import enIdentity from '../../public/i18n/identity/en.json';
import arStudents from '../../public/i18n/students/ar.json';
import enStudents from '../../public/i18n/students/en.json';

const LANGUAGES = [
  {
    language: 'ar' as const,
    translations: { ...arRoot, students: arStudents },
    identity: arIdentity,
  },
  {
    language: 'en' as const,
    translations: { ...enRoot, students: enStudents },
    identity: enIdentity,
  },
];

/** A key without a translation would show as itself. */
const KEY = /(students|common|validation|errors)\.\w/;

const textAt = (tree: object, key: string): unknown =>
  key.split('.').reduce<unknown>((at, name) => (at as Record<string, unknown>)?.[name], tree);

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe.each(LANGUAGES)('suspending in $language', ({ language, translations, identity }) => {
  const words = language === 'ar' ? /موقوف/ : /Suspended/;

  it('names the status, the action with its form, and the history', async () => {
    const { http } = await setUp({ permissions: [SP.studentsSuspend], language, translations });
    const student = { id: 's1', fullNameAr: 'سالم', fullNameEn: 'Salem' };

    const tag = TestBed.createComponent(StatusTag);
    tag.componentRef.setInput('status', 'Suspended');
    tag.detectChanges();
    expect((tag.nativeElement as HTMLElement).textContent).toMatch(words);

    const action = TestBed.createComponent(StudentSuspension);
    action.componentRef.setInput('student', { ...student, status: 'Active' } as StudentDetails);
    action.componentRef.setInput('stands', false);
    const el = action.nativeElement as HTMLElement;
    const on = hands(
      http,
      () => el,
      () => action.detectChanges(),
    );
    await on.settle();
    await on.press(translations.students.suspension.action);
    await on.submit();
    expect(on.dialog().textContent).toContain(translations.students.suspension.text);
    expect(on.dialog().textContent).not.toMatch(KEY);
    await on.press(translations.common.cancel, on.dialog());

    const history = TestBed.createComponent(Suspensions);
    history.componentRef.setInput('suspensions', [
      {
        id: 'x',
        reason: 'R',
        suspendedAt: '2026-12-01T08:00:00Z',
        endedAt: '2026-12-02T08:00:00Z',
      },
    ]);
    history.detectChanges();
    const shown = (history.nativeElement as HTMLElement).textContent!;
    expect(shown).toContain(translations.students.suspension.ended);
    expect(shown).not.toMatch(KEY);
  });

  it.each(['not_active', 'already_suspended', 'not_suspended', 'lift_first'])(
    'explains the refusal %s in its own words',
    (code) => {
      const key = studentsErrorKey({ status: 409, code: `students.suspension.${code}` })!;
      expect(textAt(translations, key)).toEqual(expect.stringMatching(/\S/));
    },
  );

  it('tells a guardian at sign-in only that the access is paused, and to contact the school', () => {
    const { key } = signInError({ status: 401, code: 'auth.guardian_access_paused', title: '' });
    const told = textAt({ identity }, key);
    expect(told).toEqual(expect.stringMatching(language === 'ar' ? /المدرسة/ : /school/));
    // Neither that a student is suspended nor why.
    expect(told).not.toMatch(words);
  });

  it('names the permission in the role matrix', () => {
    expect(textAt(translations, `permissions.${SP.studentsSuspend}`)).toMatch(/\S/);
  });
});
