import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { HomeData } from '@modules/home/data-access/models';
import { buildTasks } from '@modules/home/data-access/tasks';
import { HomeQueue } from '@modules/home/feature-home/home-queue';
import { NewReportDiscussion } from '@modules/conversations/feature-report-discussion/new-report-discussion';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { render, reportDiscussion } from '@modules/conversations/testing';
import { ProgressReport, ReportContent } from '@modules/iep/data-access/report-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { drawnAt } from '@modules/iep/testing/drawing-width';
import { openForGuardian } from '@modules/iep/testing/open-my-iep';
import {
  draftReport,
  guardianReport,
  publishedReport,
  reportContent,
} from '@modules/iep/testing/report-data';
import { words } from '@modules/iep/testing/words';
import { of, throwError } from 'rxjs';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arConversations from '../../public/i18n/conversations/ar.json';
import enConversations from '../../public/i18n/conversations/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, conversations: arConversations, home: arHome, iep: arIep },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, conversations: enConversations, home: enHome, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|home|conversations|common|validation|errors)\.\w|[{}]|undefined|null/;

async function letter(given: Language, content: ReportContent = reportContent, query = '') {
  drawnAt(360);
  const page = await openForGuardian(`/my-children/s1/reports/r1${query}`, given);
  page.http
    .expectOne('/api/v1/iep/my-children/s1/reports/r1')
    .flush({ ...guardianReport, content });
  await page.render();
  return page;
}

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('progress reports, with the real translations', () => {
  afterEach(() => {
    localStorage.removeItem('masara.lang');
    vi.unstubAllGlobals();
  });

  it.each([
    {
      ...arabic,
      texts: [
        'سارة أتقنت مهارتين جديدتين',
        'هدى، الإشراف',
        'ما تستطيع فعله الآن',
        'ما نعمل عليه',
        'كيف تساعدونها في البيت',
        'الجلسات التي عُقدت: 18 من 26',
        'لم تُعقد: 5',
        'غياب طفلكم: 3',
        'قيد الإكمال: 1',
        'لم تُسجَّل بعد: 2',
        'أوقفنا العمل على المهارة في 26/04/2026.',
        'اسألوا المشرف',
      ],
      bars: ['5 من 5، متقنة', '5 من 5، متقنة', '4 من 5، قريبة من الإتقان'],
      staffWords: /هدف|أهداف|قاعدة|خط الأساس|القيمة المستهدفة|مراجعة|ملاحظة/,
    },
    {
      ...english,
      texts: [
        'Sara mastered two new skills',
        'Huda, Supervisor',
        'What she can do now',
        "What we're working on",
        'How you can help at home',
        'Sessions held: 18 of 26',
        'Not held: 5',
        'Your child was absent: 3',
        'Being completed: 1',
        'Not recorded yet: 2',
        'We stopped working on the skill on 26/04/2026.',
        'Ask the Supervisor',
      ],
      bars: ['5 of 5, mastered', '5 of 5, mastered', '4 of 5, close to mastery'],
      staffWords: /objective|goal|rule|baseline|review|minimum|note/i,
    },
  ])('the letter is in plain words, without a percent ($language)', async (given) => {
    const { el } = await letter(given);
    const text = words(el);
    for (const part of given.texts) expect(text).toContain(part);
    expect([...el.querySelectorAll('.bar')].map((b) => b.getAttribute('aria-label'))).toEqual(
      given.bars,
    );
    expect(text).not.toMatch(RAW);
    expect(text).not.toMatch(given.staffWords);
    expect(text).not.toContain('%');
  });

  it.each([
    [arabic, 'Female', 1, 0, 'سارة أتقنت مهارة جديدة'],
    [arabic, 'Female', 3, 0, 'سارة أتقنت 3 مهارات جديدة'],
    [arabic, 'Male', 11, 0, 'سارة أتقن 11 مهارة جديدة'],
    [arabic, 'Female', 0, 1, 'سارة تعمل على مهارة واحدة'],
    [arabic, 'Male', 0, 2, 'سارة يعمل على مهارتين'],
    [arabic, 'Female', 0, 4, 'سارة تعمل على 4 مهارات'],
    [arabic, null, 2, 0, 'سارة: إتقان مهارتين جديدتين'],
    [arabic, null, 0, 4, 'سارة: العمل مستمر على 4 مهارات'],
    [arabic, 'Female', 0, 0, 'تقرير عن سارة لهذه الفترة'],
    [english, 'Female', 1, 0, 'Sara mastered a new skill'],
    [english, 'Female', 2, 3, 'Sara mastered two new skills'],
    [english, 'Female', 3, 0, 'Sara mastered 3 new skills'],
    [english, 'Female', 0, 1, 'Sara is working on one skill'],
    [english, 'Female', 0, 4, 'Sara is working on 4 skills'],
    [english, null, 0, 0, 'A report about Sara for this period'],
  ] as const)(
    'the headline follows the numbers and the child: %#',
    async (given, gender, masteredInPeriod, workingOn, headline) => {
      const student = { ...reportContent.student, gender };
      const { el } = await letter(given, {
        ...reportContent,
        student,
        headline: { masteredInPeriod, workingOn },
      });
      expect(words(el.querySelector('.headline'))).toBe(headline);
    },
  );

  it.each([
    {
      ...arabic,
      skills: [
        ['أول الفترة', '45%', 'المطلوب', '80%', 'نسبة الإجابات الصحيحة.'],
        ['عند إعداد الخطة: 35% من الإجابات صحيحة، في 02/03/2026.'],
        ['تغيّر المطلوب من 70% من الإجابات صحيحة إلى 75% من الإجابات صحيحة في 12/04/2026.'],
      ].flat(),
      mastered: ['أُتقنت المهارة في 10/05/2026.', 'تحققنا من المهارة بعد مدة: ما زالت ثابتة.'],
      starts: ['وحدة القياس: تذكيرات.', 'هنا الأقل أفضل.'],
    },
    {
      ...english,
      skills: [
        ['Start of the period', '45%', 'Target', '80%', 'The share of correct answers.'],
        ['When the plan was made: 35% correct, on 02/03/2026.'],
        ['The target changed from 70% correct to 75% correct on 12/04/2026.'],
      ].flat(),
      mastered: [
        'The skill was mastered on 10/05/2026.',
        'We checked the skill again later: it is still holding.',
      ],
      starts: ['Counted in: reminders.', 'Here, lower is better.'],
    },
  ])('a skill has its numbers and what changed ($language)', async (given) => {
    for (const [i, texts] of [
      [0, given.skills],
      [1, given.mastered],
      [3, given.starts],
    ] as const) {
      const { el } = await letter(given, reportContent, `?skill=${i}`);
      for (const text of texts) expect(words(el)).toContain(text);
      expect(words(el)).not.toMatch(RAW);
      TestBed.resetTestingModule();
    }
  });

  it.each([
    [arabic, draftReport, 'مسودة'],
    [arabic, publishedReport, 'منشور'],
    [english, draftReport, 'Draft'],
    [english, publishedReport, 'Published'],
  ] as const)('the page of the staff has all its texts: %#', async (given, report, state) => {
    const page = await openStaff(given, report);
    expect(words(page.el.querySelector('.facts app-tag'))).toBe(state);
    for (const button of [...page.el.querySelectorAll<HTMLElement>('app-report-text button')]) {
      if (button.isConnected) button.click();
      await page.tick();
    }
    expect(words(page.el)).not.toMatch(RAW);
    // The staff speak of objectives.
    expect(words(page.el)).not.toMatch(/\bskill|مهارة/i);
  });

  async function openStaff({ language, translations }: Language, report: ProgressReport) {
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
    const opened = await openCatalog(
      '/iep/reports/r1',
      [{ path: 'iep', children: iepRoutes }],
      [],
      { language, translations },
    );
    const tick = async () => {
      for (let i = 0; i < 3; i++) await opened.tick();
    };
    await tick();
    opened.http.expectOne('/api/v1/iep/reports/r1').flush(report);
    await tick();
    return { ...opened, tick };
  }

  it.each([
    [arabic, 'جديد لكم: تقرير تقدم', 'قراءة تقرير تقدم جديد', 'تقرير بانتظار النشر'],
    [english, 'New for you: a progress report', 'Read a new progress report', 'Report to publish'],
  ] as const)('the home page has its lines: %#', async (given, line, read, publish) => {
    // Only for the languages and the settings around it.
    await openForGuardian('/my-children/s1/iep', given);
    const child = { studentId: 's1', fullNameAr: 'هدى', fullNameEn: 'Huda' };
    const days = { reportId: 'r1', firstDay: '2026-03-15', lastDay: '2026-06-15' };
    const student = { id: 's1', fullNameAr: 'هدى', fullNameEn: 'Huda' };
    const data = {
      ...{ children: [child], unopenedReports: [{ ...days, studentId: 's1' }] },
      reportsToPublish: [{ ...days, student }],
      ...{ parentItemsToAnswer: [], activitiesToDo: [], myStudents: [], uncoveredCareTeams: [] },
      ...{ mySections: [], myPendingObjectives: [], classAccommodations: [], sessionStudents: 0 },
      sessionsNeedingAction: { items: [], totalCount: 0 },
      careTeamStudents: { items: [], totalCount: 0 },
      ...{ students: null, education: null, overview: null },
    } as unknown as HomeData;
    const fixture = TestBed.createComponent(HomeQueue);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('tasks', buildTasks(data, new Map()));
    fixture.componentRef.setInput('parent', true);
    await fixture.whenStable();
    const text = words(fixture.nativeElement);
    for (const part of [line, read, publish]) expect(text).toContain(part);
    expect(text).not.toMatch(/home\.\w/);
  });

  // One person would be addressed by these. The letter speaks to the parents together.
  const TO_ONE = /(طفل|رسالت|رد|يمكن|إمكان|تغييرات|نص|تعديل)ك(?!م)|اضغط(?!وا)|الذي تكتب(?!ون)/;

  it('speaks to the parents together around the letter too, in Arabic', async () => {
    for (const query of ['', '?skill=0']) {
      const { el } = await letter(arabic, reportContent, query);
      expect(words(el)).not.toMatch(TO_ONE);
      for (const named of el.querySelectorAll('[aria-label]')) {
        expect(named.getAttribute('aria-label')).not.toMatch(/ك(?= )/);
      }
      TestBed.resetTestingModule();
    }
    const gone = await openForGuardian('/my-children/s1/reports/r1', arabic);
    gone.http
      .expectOne('/api/v1/iep/my-children/s1/reports/r1')
      .flush(null, { status: 404, statusText: 'Not found' });
    await gone.render();
    expect(words(gone.el)).not.toMatch(TO_ONE);
    TestBed.resetTestingModule();

    const child = await openForGuardian('/my-children/s1/iep', arabic);
    child.http
      .expectOne('/api/v1/iep/my-children/s1/reports')
      .flush([{ id: 'r1', firstDay: '2026-03-15', lastDay: '2026-06-15', isOpened: false }]);
    await child.render();
    expect(words(child.el.querySelector('app-my-reports h2'))).toBe('تقارير تقدم طفلكم');
    TestBed.resetTestingModule();

    const error = {
      status: 404,
      code: 'conversations.report_discussions.report_not_found',
      title: '',
    };
    const form = await render(NewReportDiscussion, {
      ...arabic,
      isGuardian: true,
      inputs: { reportId: 'r1' },
      api: { writeAboutReport: () => throwError(() => error) },
    });
    form.type('#report-message', 'x');
    await form.submit();
    expect(words(form.el)).toContain('رسالتكم');
    expect(words(form.el)).not.toMatch(TO_ONE);
  });

  it.each([
    { kind: 'ReportDiscussion' as const, isGuardian: true, isTogether: true },
    { kind: 'ReportDiscussion' as const, isGuardian: false, isTogether: false },
    { kind: 'Question' as const, isGuardian: true, isTogether: false },
  ])('so does its discussion, and no other page: %o', async ({ kind, isGuardian, isTogether }) => {
    for (const canWrite of [true, false]) {
      const page = await render(ConversationPage, {
        ...arabic,
        isGuardian,
        userId: 'u1',
        inputs: { id: 'c1' },
        api: {
          conversation: () => of({ ...reportDiscussion, kind, canWrite }),
          myChildren: () => of([]),
        },
      });
      const text = words(page.el);
      if (isTogether) expect(text).not.toMatch(TO_ONE);
      else expect(text).toMatch(TO_ONE);
      if (canWrite) expect(text).toContain(isTogether ? 'ردكم' : 'ردك');
      TestBed.resetTestingModule();
    }
  });

  it.each([
    [arabic, 'ولي أمر سابق'],
    [english, 'A former guardian'],
  ] as const)('a guardian whose account was erased is named alike: %#', async (given, name) => {
    const openings = [{ guardian: null, openedAt: '2026-06-17T08:00:00Z' }];
    const page = await openStaff(given, { ...publishedReport, openings });
    expect(words(page.el.querySelector('.openings'))).toContain(name);
    TestBed.resetTestingModule();
    const messages = [{ ...reportDiscussion.messages[0], author: null }];
    const discussion = await render(ConversationPage, {
      ...given,
      inputs: { id: 'c1' },
      api: { conversation: () => of({ ...reportDiscussion, openedBy: null, messages }) },
    });
    expect(words(discussion.el.querySelector('app-conversation-message .by strong'))).toBe(name);
  });

  it.each([arabic, english])('the discussion has all its texts ($language)', async (given) => {
    for (const isGuardian of [true, false]) {
      for (const code of [
        'report_not_found',
        'opening_not_allowed',
        'not_published',
        'student_left',
      ]) {
        const error = { status: 409, code: `conversations.report_discussions.${code}`, title: '' };
        const form = await render(NewReportDiscussion, {
          ...given,
          isGuardian,
          inputs: { reportId: 'r1' },
          api: { writeAboutReport: () => throwError(() => error) },
        });
        form.type('#report-message', 'x');
        await form.submit();
        expect(form.el.querySelector('[role=alert]')).not.toBeNull();
        expect(words(form.el)).not.toMatch(RAW);
        TestBed.resetTestingModule();
      }
      const page = await render(ConversationPage, {
        ...given,
        isGuardian,
        inputs: { id: 'c1' },
        api: { conversation: () => of(reportDiscussion), myChildren: () => of([]) },
      });
      expect(words(page.el)).not.toMatch(RAW);
      TestBed.resetTestingModule();
    }
  });
});
