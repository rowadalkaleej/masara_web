import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  ERASURE_ASKERS,
  ERASURE_REFUSALS,
  HOLD_REASONS,
} from '@modules/students/data-access/erasure.models';
import { StudentDetails } from '@modules/students/data-access/models';
import {
  BASE,
  ended,
  erased,
  hands,
  openErasure,
  preview,
  request,
  setUp,
} from '@modules/students/feature-erasure/testing';
import { studentsErrorKey } from '@modules/students/ui/student-ui';
import { StudentErasure } from '@modules/students/ui/student-erasure';
import { PermissionMatrix } from '@modules/identity/ui/permission-matrix';
import arConfiguration from '../../public/i18n/configuration/ar.json';
import enConfiguration from '../../public/i18n/configuration/en.json';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arStudents from '../../public/i18n/students/ar.json';
import enStudents from '../../public/i18n/students/en.json';

const LANGUAGES = [
  {
    language: 'ar' as const,
    translations: { ...arRoot, students: arStudents, configuration: arConfiguration },
  },
  {
    language: 'en' as const,
    translations: { ...enRoot, students: enStudents, configuration: enConfiguration },
  },
];

/** A key without a translation would show as itself. */
const KEY = /(students|common|validation|definitions|errors|permissions|configuration)\.\w/;

/** The text at a key, or undefined. */
const textAt = (tree: object, key: string): unknown =>
  key.split('.').reduce<unknown>((at, name) => (at as Record<string, unknown>)?.[name], tree);

/** The names of the choices, buttons and fields too, not only what is written. */
const allTexts = (el: Element) =>
  [
    el.textContent,
    ...[...el.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')),
  ].join(' ');

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe.each(LANGUAGES)('erasing student data in $language', ({ language, translations }) => {
  const REQUEST = `${BASE}/erasure-requests/r1`;

  it('names everything on the requests and in their forms', async () => {
    const page = await openErasure({
      language,
      translations,
      requests: [
        request,
        ...ERASURE_ASKERS.map((askedBy, i) => ({ ...request, id: `a${i}`, askedBy, daysLeft: -i })),
        ...ERASURE_REFUSALS.map((refusalReason, i) => ({
          ...request,
          id: `d${i}`,
          studentNameAr: null,
          extension: {
            days: 5,
            reason: 'x',
            at: request.recordedAt,
            byName: null,
            telling: 'Sent' as const,
          },
          decision: {
            decision: i ? ('Refused' as const) : ('Approved' as const),
            refusalReason,
            note: null,
            at: request.recordedAt,
            byName: null,
            telling: (['No', 'Waiting', 'Sent', 'Failed'] as const)[i % 4],
          },
        })),
      ],
    });
    expect(allTexts(page.el)).not.toMatch(KEY);

    const text = translations.students.erasure;
    for (const action of [text.refuse.action, text.extend.action]) {
      await page.press(action);
      await page.tick('app-tell-choice input[value=false]');
      expect(allTexts(page.dialog())).not.toMatch(KEY);
      await page.press(translations.common.cancel, page.dialog());
      await page.answer(`${BASE}/erasure-requests`, {
        items: [request],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
    }

    await page.press(text.approve.action);
    await page.answer(`${REQUEST}/preview`, preview);
    const said = page.dialog().textContent!.replace(/[\u2066-\u2069]/g, '');
    expect(said).toContain('30/06/2036');
    expect(said).toContain(text.backups.replace('{{day}}', '28/03/2027'));
    // What must be typed stands with the field, in the language of the page.
    const name = language === 'ar' ? 'سالم خالد' : 'Salem Khaled';
    const label = page.dialog().querySelector('#approve-name-label')!.textContent!;
    expect(label.replace(/[\u2066-\u2069]/g, '')).toContain(
      text.typeName.replace('{{name}}', name),
    );
    expect(page.dialog().querySelector('#erasure-student')!.textContent).toContain(name);
    await page.tick('app-tell-choice input[value=false]');
    expect(page.dialog().textContent).toContain(text.tell.ruleDecision);
    expect(allTexts(page.dialog())).not.toMatch(KEY);
  });

  it('names everything on the list of ended periods, on the run and on who received the data', async () => {
    const page = await openErasure({ language, translations, tab: 'ended' });
    await page.answer(`${BASE}/ended-periods`, {
      ended: [
        ended(1),
        ended(2, { period: 'Medical', parts: ['Rest', 'Medical'] }),
        ended(3, { period: 'Applicant', status: 'Applicant', hasOpenRequest: true }),
      ],
      onHold: [ended(8)],
      withoutDay: [{ ...ended(9), lastLeftOn: '2024-06-30' }],
    });
    expect(allTexts(page.el)).not.toMatch(KEY);
    await page.tick('.toolbar input[type=checkbox]');
    await page.press(translations.students.erasure.ended.erase.replace('{{count}}', '2'));
    const { goes } = translations.students.erasure.confirm;
    expect(page.dialog().textContent).toContain(goes.Rest);
    expect(page.dialog().textContent).toContain(goes.All);
    expect(allTexts(page.dialog())).not.toMatch(KEY);
    await page.type('#erase-confirm', '2');
    await page.submit();
    expect(allTexts(page.el)).not.toMatch(KEY);
    await page.answer(`${BASE}/s1/erase`, {
      ...erased('s1'),
      recipients: ['Guardian', 'OutsideCentre', 'PrintedIep'].map((kind) => ({ kind, name: 'x' })),
    });
    (await page.sent(`${BASE}/s2/erase`)).error(new ProgressEvent('error'));
    await page.settle();
    const { run, recipients } = translations.students.erasure;
    expect(page.el.querySelector('.unknown')!.textContent).toContain(run.noAnswer);
    expect(page.el.textContent).toContain(recipients.erased.Rest);
    const backups = page.el.querySelector('.backups')!.textContent!;
    expect(backups.replace(/[\u2066-\u2069]/g, '')).toContain(
      translations.students.erasure.backups.replace('{{day}}', '28/03/2027'),
    );
    expect(allTexts(page.el)).not.toMatch(KEY);
  });

  it('names everything on the student file', async () => {
    const { http } = await setUp({ language, translations });
    const fixture = TestBed.createComponent(StudentErasure);
    fixture.componentRef.setInput('student', {
      id: 's1',
      fullNameAr: 'سالم',
      fullNameEn: 'Salem',
      dateOfBirth: '2000-01-01',
    } as StudentDetails);
    const el = fixture.nativeElement as HTMLElement;
    const on = hands(
      http,
      () => el,
      () => fixture.detectChanges(),
    );
    await on.answer(`${BASE}/erasure-requests`, { totalCount: 0 });
    await on.answer(`${BASE}/erasure-holds`, []);
    expect(allTexts(el)).not.toMatch(KEY);
    const text = translations.students.erasure;
    await on.press(text.request.record);
    await on.answer(`${BASE}/s1/parents`, []);
    for (const asker of ERASURE_ASKERS) {
      await on.tick(`input[value=${asker}]`);
      expect(allTexts(on.dialog())).not.toMatch(KEY);
    }
    await on.press(translations.common.cancel, on.dialog());
    await on.answer(`${BASE}/erasure-requests`, { totalCount: 1 });
    await on.press(text.hold.action);
    expect(allTexts(on.dialog())).not.toMatch(KEY);
    await on.press(translations.common.cancel, on.dialog());
    await on.answer(`${BASE}/erasure-holds`, [{ reason: HOLD_REASONS[0] }]);
    expect(el.textContent).toContain(text.hold.reasons.CourtCase);
    expect(allTexts(el)).not.toMatch(KEY);
  });

  it.each([
    'erasure.student_active',
    'erasure.on_hold',
    'erasure.rest_first',
    'erasure.period_not_ended',
    'erasure.parts_changed',
    'erasure_requests.not_found',
    'erasure_requests.open',
    'erasure_requests.decided',
    'erasure_requests.student_too_young',
    'erasure_requests.proof_required',
    'erasure_requests.already_extended',
    'erasure_requests.extension_too_late',
    'erasure_requests.no_contact',
    'erasure_holds.already_on_hold',
    'erasure_holds.not_found',
  ])('explains the refusal %s in its own words', (code) => {
    const key = studentsErrorKey({ status: 409, code: `students.${code}` })!;
    expect(key).toBe(`students.errors.${code}`);
    expect(textAt(translations, key)).toEqual(expect.stringMatching(/\S/));
  });

  it.each(['years', 'medicalYears', 'applicantYears'])('names the setting %s', (name) => {
    const setting = textAt(translations.configuration.settings, `students.dataKeeping.${name}`);
    expect(setting).toEqual({
      label: expect.stringMatching(/\S/),
      description: expect.stringMatching(/\S/),
    });
  });

  it('names the category of those settings', () => {
    expect(translations.configuration.categories.studentManagement).toMatch(/\S/);
  });

  it('names the permissions in the role matrix', () => {
    const codes = ['students.erasure.request', 'students.erasure.decide'];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { [language]: translations },
          translocoConfig: { availableLangs: [language], defaultLang: language },
        }),
      ],
    });
    const fixture = TestBed.createComponent(PermissionMatrix);
    // Label keys as the API builds them.
    fixture.componentRef.setInput('catalog', [
      {
        module: 'students',
        labelKey: 'permissions.modules.students',
        groups: [
          {
            group: 'erasure',
            labelKey: 'permissions.groups.students.erasure',
            permissions: codes.map((code) => ({
              code,
              minimumLevel: 'branch',
              labelKey: `permissions.${code}`,
            })),
          },
        ],
      },
    ]);
    fixture.componentRef.setInput('level', 'platform');
    fixture.componentRef.setInput('selected', new Set());
    fixture.componentRef.setInput('editorPermissions', new Set(codes));
    fixture.detectChanges();
    const shown = (fixture.nativeElement as HTMLElement).textContent!;
    // The matrix shows the code of each on purpose.
    expect(shown).not.toMatch(/permissions\.\w/);
    expect(shown).toContain(translations.permissions.students.erasure.decide);
  });
});
