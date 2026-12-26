import { TestBed } from '@angular/core/testing';
import { AuthService, STUDENT_LINKS } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { DIAGNOSIS_STUDENT_LINKS } from '@modules/diagnosis';
import { IEP_STUDENT_LINKS } from '@modules/iep';
import { HistoryChange, HistoryItem, HistoryKind, Iep } from '@modules/iep/data-access/models';
import { iepRoutes } from '@modules/iep/iep.routes';
import {
  draft,
  inPrimary,
  options,
  primaryOptions,
  sara,
  started,
  summary,
} from '@modules/iep/testing/iep-data';
import { answerTeam } from '@modules/iep/testing/open-iep';
import { appConfig } from './app.config';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, diagnosis: arDiagnosis, iep: arIep },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, diagnosis: enDiagnosis, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|diagnosis|definitions|common|validation|status)\.\w|[{}]|undefined|null/;

const API = '/api/v1/iep';
const IEP = `${API}/ieps/i1`;
const team = {
  canAddAnyone: true,
  canAddMatching: true,
  canRemove: true,
  members: [],
  requiredSpecializations: [],
};
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

const value = (text: string) => ({ value: text, ar: null, en: null });
const change = (field: string, before: string | null, after: string | null): HistoryChange => ({
  field,
  before: before === null ? null : value(before),
  after: after === null ? null : value(after),
  of: null,
});
/** Every field that the API names in the history. */
const CHANGES: HistoryChange[] = [
  {
    field: 'ageRange',
    before: null,
    after: { value: null, ar: 'الابتدائية', en: 'Primary' },
    of: null,
  },
  {
    field: 'template',
    before: { value: null, ar: 'القياسي', en: 'Standard' },
    after: { value: null, ar: 'الابتدائية', en: 'Primary' },
    of: null,
  },
  change('length', 'EndOfAcademicYear', 'Months'),
  change('lengthMonths', null, '6'),
  change('noticeDays', '14', '30'),
  change('graceDays', '7', '2'),
  change('behaviourPlan', 'Hidden', 'Shown'),
  change('transitionPlan', 'Shown', 'Required'),
  change('familyRole', 'Hidden', 'Required'),
  change('consultation', 'Hidden', 'Shown'),
  change('sessionsWithoutImprovement', '4', null),
  change('daysWithoutSession', null, '21'),
  change('followUpCheckDays', '28', '42'),
  change('masteryRule.sessions', '3', '2'),
  change('masteryRule.consecutive', 'true', 'false'),
  change('guardianSees', '', 'Progress,Services'),
  change('familyPriorities', null, 'Water'),
  change('studentViews', 'Play', null),
  {
    field: 'strengths',
    before: { value: null, ar: 'ب', en: 'B' },
    after: null,
    of: { value: null, ar: 'التواصل', en: 'Communication' },
  },
  {
    field: 'needs',
    before: null,
    after: { value: null, ar: 'ب', en: 'B' },
    of: { value: null, ar: 'التواصل', en: 'Communication' },
  },
];
const KINDS: HistoryKind[] = [
  'Created',
  'AgeRangeChosen',
  'TemplateSwitched',
  'SetUp',
  'SettingsChanged',
  'PresentLevelChanged',
  'FamilyPrioritiesChanged',
  'StudentViewsChanged',
];
const history = KINDS.map((kind, i): HistoryItem => ({
  id: kind,
  kind,
  by: sara,
  at: '2026-03-12T08:00:00Z',
  changes: i === 4 ? CHANGES : [],
}));

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the IEP screens, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(url: string, { language, translations }: Language) {
    TestBed.overrideProvider(AuthService, {
      useValue: {
        accessToken: () => null,
        isAuthenticated: () => false,
        user: () => null,
        permissions: () => new Set(),
        hasPermission: () => false,
        hasPermissionAny: () => false,
      },
    });
    const opened = await openCatalog(url, [{ path: 'iep', children: iepRoutes }], [], {
      language,
      translations,
    });
    const tick = async () => {
      for (let i = 0; i < 3; i++) await opened.tick();
    };
    await tick();
    return { ...opened, tick };
  }

  async function openPlan(iep: Iep, given: Language) {
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush(iep);
    await page.tick();
    await answerTeam({ http: page.http, render: page.tick }, team);
    page.http
      .expectOne((r) => r.url === `${IEP}/history`)
      .flush({ items: history, page: 1, pageSize: 10, totalCount: 99 });
    await page.tick();
    return page;
  }

  it.each([
    {
      ...arabic,
      age: 'العمر: 4 سنوات وشهران',
      question: 'قالب هذه الفئة هو «قالب الابتدائية»، والمختار الآن «قالب الطفولة المبكرة».',
      answers: ['نعم، استخدام «قالب الابتدائية»', 'لا، إبقاء «قالب الطفولة المبكرة»'],
      held: 'أجب عن سؤال القالب أولًا لبدء الخطة.',
    },
    {
      ...english,
      age: 'Age: 4 years and 2 months',
      question:
        'The template of this age range is "Primary template". The one chosen now is "Early years template".',
      answers: ['Yes, use "Primary template"', 'No, keep "Early years template"'],
      held: 'Answer the question about the template first to start the IEP.',
    },
  ])('have every text on the first screen and its question ($language)', async (given) => {
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush(inPrimary);
    await page.tick();
    page.http.expectOne(`${IEP}/set-up`).flush(primaryOptions);
    await page.tick();
    expect(document.documentElement.dir).toBe(given.dir);
    expect(words(page.el.querySelector('.age')!)).toContain(given.age);
    const question = page.el.querySelector('.question')!;
    expect(words(question)).toContain(given.question);
    expect([...question.querySelectorAll('button')].map(words)).toEqual(given.answers);
    expect(words(page.el.querySelector('.start')!)).toContain(given.held);
    page.el.querySelector<HTMLElement>('.age button')!.click();
    await page.tick();
    expect(page.el.querySelectorAll('.ranges button')).toHaveLength(2);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, rule: '3 جلسات (متتالية)' },
    { ...english, rule: '3 sessions in a row' },
  ])('have every text on the page of a template ($language)', async (given) => {
    const page = await open('/iep/ieps/i1?template=t0', given);
    page.http.expectOne(IEP).flush(draft);
    await page.tick();
    page.http.expectOne(`${IEP}/set-up`).flush(options);
    await page.tick();
    const template = page.el.querySelector('app-template-page')!;
    expect(words(template)).toContain(given.rule);
    expect(template.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['موعد التفعيل المستهدف', 'مستوى الأداء الحالي', 'الخدمات الأكاديمية', 'خط الأساس'],
      changes: [
        'من «—» إلى «6 أشهر»',
        'من «4 جلسات» إلى «متوقف»',
        'من «3 جلسات» إلى «جلستان»',
        'من «لا شيء» إلى «التقدم والخدمات»',
      ],
    },
    {
      ...english,
      texts: ['Activate by', 'Present level', 'Academic services', 'Baseline'],
      changes: [
        'from "—" to "6 months"',
        'from "4 sessions" to "Off"',
        'from "3 sessions" to "2 sessions"',
        'from "Nothing" to "Progress and Services"',
      ],
    },
  ])('have every text on the plan, its forms and its history ($language)', async (given) => {
    const page = await openPlan(started, given);
    for (const text of given.texts) expect(page.el.textContent).toContain(text);
    for (const text of given.changes) {
      expect(words(page.el.querySelector('app-history-card')!)).toContain(text);
    }
    expect(page.el.textContent).not.toMatch(RAW);

    for (const selector of ['app-present-level-editor', 'app-settings-card', 'app-note-card']) {
      page.el.querySelector<HTMLElement>(`${selector} .title button`)!.click();
      await page.tick();
      const part = page.el.querySelector(selector)!;
      expect(part.querySelector('form')).not.toBeNull();
      expect(part.textContent).not.toMatch(RAW);
    }
  });

  it.each([arabic, english])('have every text of the other statuses ($language)', async (given) => {
    const page = await open('/iep/students/s1', given);
    const statuses = ['Draft', 'Active', 'Completed', 'Cancelled'] as const;
    page.http
      .expectOne(`${API}/students/s1/ieps`)
      .flush(statuses.map((status) => ({ ...summary, id: status, status })));
    await page.tick();
    expect(page.el.querySelectorAll('.card')).toHaveLength(4);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    'iep.students.not_found',
    'iep.ieps.not_found',
    'iep.ieps.supervisor_only',
    'iep.ieps.not_open',
    'iep.ieps.not_draft',
    'iep.ieps.template_draft_only',
    'iep.ieps.age_range_not_offered',
    'iep.ieps.template_not_offered',
    'iep.present_levels.not_found',
  ])('say in both languages what %s means', (code) => {
    const path = code.split('.').slice(1);
    for (const { errors } of [arIep, enIep]) {
      const text = path.reduce<unknown>(
        (at, key) => (at as Record<string, unknown>)?.[key],
        errors,
      );
      expect(text).toEqual(expect.any(String));
    }
  });

  it('are linked from the student file, by the rule of the diagnosis page', () => {
    const links = (appConfig.providers.flat() as { provide?: unknown; useValue?: unknown }[])
      .filter((p) => p.provide === STUDENT_LINKS)
      .flatMap((p) => p.useValue);
    expect(links).toContain(IEP_STUDENT_LINKS[0]);
    expect(IEP_STUDENT_LINKS[0].visible).toBe(DIAGNOSIS_STUDENT_LINKS[0].visible);
    expect([arRoot.studentLinks.iep, enRoot.studentLinks.iep]).toEqual([
      'الخطط التربوية الفردية',
      'IEPs',
    ]);
  });
});
