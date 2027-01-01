import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@core';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { IepCalendar, IepPrint, IepWeek } from './data-access/print-models';
import {
  activated,
  completed,
  draft,
  inProgress,
  longerTime,
  mastered,
  noSections,
  objective,
  point,
  readOnly,
  sara,
  social,
  speech,
  started,
  teamMeeting,
  worked,
} from './testing/iep-data';
import { IEP, openIep, openPlan } from './testing/open-iep';
import { Opened, dialog } from './testing/page-actions';

const PRINT = `${IEP}/print`;
const PRINTINGS = `${IEP}/printings`;
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

/** `count` weeks from Sunday 8 March 2026, of which the first `inIep` are in the IEP. */
const weeks = (count: number, inIep = count): IepWeek[] =>
  Array.from({ length: count }, (_, i) => {
    const day = (days: number) =>
      new Date(Date.UTC(2026, 2, 8 + 7 * i + days)).toISOString().slice(0, 10);
    return {
      number: i + 1,
      startDate: day(0),
      endDate: day(4),
      schoolDays: i === 2 ? 0 : 5,
      daysOff: i === 2 ? [{ nameAr: 'إجازة الربيع', nameEn: 'Spring break' }] : [],
      isInIep: i < inIep,
    };
  });
const calendar: IepCalendar = {
  weeks: weeks(20, 15),
  isCut: false,
  objectives: [{ id: 'o1', name: objective.performance, firstWeek: 1, lastWeek: 15 }],
  sessionServices: [
    {
      id: 'v1',
      name: { ar: 'علاج النطق', en: 'Speech therapy' },
      firstWeek: 2,
      lastWeek: 4,
      sessions: Array(20).fill(0),
    },
  ],
  supportServices: [
    {
      id: 'w1',
      name: { ar: 'دعم اجتماعي', en: 'Social support' },
      firstWeek: null,
      lastWeek: null,
    },
  ],
};
const onPaper: IepPrint = {
  printedOn: '2026-04-02',
  printedBy: sara,
  iep: readOnly({
    ...activated,
    services: {
      ...activated.services,
      sessionServices: [speech],
      supportServices: [social],
      medicalSupport: { staffNote: 'Has asthma' },
    },
    accommodations: { ...activated.accommodations, items: [longerTime] },
    placement: { kind: 'ResourceRoom', periodsPerWeek: null, sharedActivities: null },
    teamMeeting,
  }),
  calendar,
};

async function openPrinted(print: Partial<IepPrint> = {}) {
  const page = await openIep('/iep/ieps/i1/print');
  await page.click(page.button('iep.print.prepare'));
  page.http.expectOne(PRINT).flush({ ...onPaper, ...print });
  await page.render();
  return page;
}
const sheetRules = () =>
  [...document.head.querySelectorAll('style')]
    .map((s) => s.textContent!)
    .find((s) => s.includes('@page'));

describe('printing an IEP', () => {
  let printed: ReturnType<typeof vi.fn>;
  beforeEach(() => vi.stubGlobal('print', (printed = vi.fn())));
  afterEach(() => vi.unstubAllGlobals());

  it.each([started, activated, completed])(
    'is a link on the page of an IEP for who may print, and asks for nothing yet ($status)',
    async (iep) => {
      const page = await openPlan(iep);
      expect(page.link('iep.print.print')!.getAttribute('href')).toBe('/iep/ieps/i1/print');
      page.http.expectNone(PRINT);
    },
  );

  it('is not there for who only reads', async () => {
    const page = await openPlan(readOnly(activated));
    expect(page.link('iep.print.print')).toBeUndefined();
    expect(page.button('iep.print.log.show')).toBeUndefined();
  });

  it('says that it is logged before it asks, and asks once, however often it is printed', async () => {
    const page = await openIep('/iep/ieps/i1/print');
    expect(page.el.textContent).toContain('iep.print.isLogged');
    page.http.expectNone(PRINT);
    page.http.expectNone(IEP);

    page.button('iep.print.prepare')!.focus();
    await page.click(page.button('iep.print.prepare'));
    expectFocusWaitsOn('iep.print.prepare');
    page.http.expectOne(PRINT).flush(onPaper);
    await page.render();
    expect(document.activeElement).toBe(page.el.querySelector('.head h2'));
    // It can be read first.
    expect(printed).not.toHaveBeenCalled();
    await page.click(page.button('iep.print.print'));
    await page.click(page.button('iep.print.print'));
    expect(printed).toHaveBeenCalledTimes(2);
    await TestBed.inject(LanguageService).use('ar');
    localStorage.removeItem('masara.lang');
    await page.render();
    expect(words(page.el.querySelector('.head'))).toContain('ريم');
    page.http.expectNone(PRINT);
  });

  it('has the progress of the IEP, of a goal and of an objective, and no button for a chart', async () => {
    const page = await openPrinted({ iep: readOnly(inProgress(worked)) });
    const paper = page.el.querySelector('app-printed-iep')!;
    expect(paper.querySelectorAll('app-progress-average')).toHaveLength(2);
    expect(words(paper.querySelector('app-objective-progress'))).toContain('58.3%');
    expect(words(paper.querySelector('app-objective-progress'))).toContain('09/04/2026');
    expect(paper.querySelectorAll('button')).toHaveLength(0);
  });

  it('says that an objective and its goal are mastered, and nothing of who, why or the check', async () => {
    const mastery = { ...mastered.mastery!, reason: 'Does it at home' };
    const iep = readOnly(inProgress({ ...mastered, mastery }));
    const academicServices = [{ ...iep.academicServices[0], isMastered: true }];
    const page = await openPrinted({ iep: { ...iep, academicServices } });
    const goals = page.el.querySelector('.goals')!;
    expect(words(goals.querySelector('app-progress-average app-tag'))).toBe(
      'iep.objectives.statuses.Mastered',
    );
    expect(words(goals.querySelector('.marks'))).toBe('iep.objectives.statuses.Mastered');
    expect(words(goals)).not.toMatch(/Does it at home|masteredBy|masteryReason|check|Sara/);
  });

  it.each([0, 2])(
    'does not say on paper that the percent is based on %i sessions',
    async (basedOn) => {
      const progress = { ...worked.progress!, basedOn };
      const page = await openPrinted({ iep: readOnly(inProgress({ ...worked, progress })) });
      const shown = words(page.el.querySelector('app-objective-progress'));
      expect(shown).toContain('58.3%');
      expect(shown).not.toMatch(/noneCounts|basedOn/);
    },
  );

  it('says why it was refused, and can be asked again', async () => {
    const page = await openIep('/iep/ieps/i1/print');
    page.button('iep.print.prepare')!.focus();
    await page.click(page.button('iep.print.prepare'));
    page.http
      .expectOne(PRINT)
      .flush({ code: 'iep.ieps.supervisor_only' }, { status: 403, statusText: 'Forbidden' });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.print.supervisorOnly');
    expectFocusOn('iep.print.prepare');
    await page.click(page.button('iep.print.prepare'));
    page.http.expectOne(PRINT);
  });

  it('has the head, and every part with something in it in the order of the IEP', async () => {
    const page = await openPrinted();
    const head = words(page.el.querySelector('.head'))!;
    for (const text of [
      'app.school',
      'Reem',
      'RA-1',
      'iep.statuses.Active',
      '12/03/2026',
      '25/06/2026',
      'Sara',
      '02/04/2026',
    ]) {
      expect(head).toContain(text);
    }
    expect(page.el.querySelector('.draft')).toBeNull();
    const titles = [...page.el.querySelectorAll('h2.card-title')].map(words);
    expect(titles).toEqual([
      'iep.about',
      'iep.guardianView.title',
      'iep.presentLevel.title',
      'iep.goals.academic.title',
      'iep.goals.skills.title',
      'iep.services.session.title',
      'iep.services.support.title',
      'iep.accommodations.title',
      'iep.placement.title',
      'iep.notes.staff-note.title',
      'iep.print.careTeam',
      'iep.teamMeeting.title',
      'iep.settingsCard.title',
      'iep.notes.family-priorities.title',
      'iep.print.calendar.title',
    ]);
    expect(page.el.textContent).toContain('Has asthma');
    expect(page.el.textContent).not.toContain('iep.notes.medications');
    expect(page.el.querySelectorAll('form, input')).toHaveLength(0);
  });

  it('asks nobody for anything on paper', async () => {
    // The point waits for an objective, and who is responsible has left the care team.
    const page = await openPrinted({ iep: { ...onPaper.iep, careTeam: [] } });
    expect(page.el.querySelectorAll('app-point-view')).toHaveLength(2);
    expect(page.el.textContent).not.toMatch(/waitsFor|leftTeam|noAccess|withoutObjectiveHint/);
  });

  it('has nothing of a consultation, also when the answer has one, and does not say that it is left out', async () => {
    const page = await openPrinted({
      iep: {
        ...onPaper.iep,
        sections: {
          ...noSections,
          consultation: {
            canAddEntry: false,
            section: { ...noSections.consultation.section, isShown: true, hasEntry: true },
            entries: [
              {
                id: 'c1',
                heldOn: '2026-04-01',
                participants: 'Mona',
                topic: 'Seating',
                outcome: 'In front',
                notes: null,
                addedBy: sara,
                addedAt: '2026-04-01T08:00:00Z',
                correctedBy: null,
                correctedAt: null,
                canEdit: false,
              },
            ],
          },
        },
      },
    });
    const paper = page.el.querySelector('app-printed-iep')!;
    expect(paper.textContent).not.toMatch(/consultation|Seating|In front/i);
    // The settings of the other sections are there.
    expect(paper.textContent).toContain('iep.settings.familyRole');
  });

  it('says of a Draft that it is one, and has no calendar', async () => {
    const page = await openPrinted({ iep: readOnly(draft), calendar: null });
    expect(words(page.el.querySelector('.draft'))).toBe('iep.print.isDraft');
    expect(page.el.querySelector('app-iep-calendar')).toBeNull();
    expect(sheetRules()).toContain('iep.statuses.Draft');
  });

  it('has the name and the number for every sheet, as text whatever is in them, until the page is left', async () => {
    const student = { ...onPaper.iep.student, fullNameEn: 'Re"em\\' };
    const page = await openPrinted({ iep: { ...onPaper.iep, student } });
    expect(sheetRules()).toContain('Re\\22 em\\5c ');
    expect(sheetRules()).toContain('RA-1');
    expect(sheetRules()).toContain('A4 landscape');
    await page.router.navigateByUrl('/iep/accommodations');
    await page.render();
    expect(sheetRules()).toBeUndefined();
  });

  it('has the points without an objective, without the word that they wait', async () => {
    const goal = { ...onPaper.iep.skillServices[0], pointsWithoutObjective: [point] };
    const page = await openPrinted({ iep: { ...onPaper.iep, skillServices: [goal] } });
    expect(page.el.textContent).toContain('iep.goals.withoutObjective');
    expect(page.el.textContent).toContain('Reads a word');
    // Only a block is kept whole on one sheet.
    expect(getComputedStyle(page.el.querySelector('app-point-view.point')!).display).toBe('block');
  });

  describe('the calendar of weeks', () => {
    const tables = (p: Pick<Opened, 'el'>) => [
      ...p.el.querySelectorAll<HTMLTableElement>('app-iep-calendar table'),
    ];
    const marks = (table: HTMLTableElement, name: string) =>
      [...table.querySelectorAll('tbody tr')]
        .filter((tr) => words(tr.querySelector('th[scope=row]')) === name)
        .flatMap((tr) => [...tr.querySelectorAll('td [aria-hidden]')].map((s) => s.textContent))
        .join('|');

    it('has a column for each of the 20 weeks with its first day, and signs that need no colour', async () => {
      const page = await openPrinted();
      const [table, ...more] = tables(page);
      expect(more).toEqual([]);
      const columns = [...table.querySelectorAll('thead .week')].map(words);
      expect(columns).toHaveLength(20);
      expect(columns[0]).toBe('1 08/03/2026');
      expect(columns[19]).toBe('20 19/07/2026');
      expect(marks(table, 'Reads ten words')).toBe('●|●|–|●|●|●|●|●|●|●|●|●|●|●|●|×|×|×|×|×');
      expect(marks(table, 'Speech therapy')).toBe('|●|–|●||||||||||||×|×|×|×|×');
      expect(marks(table, 'Social support')).toBe('||–|||||||||||||×|×|×|×|×');
      expect(words(page.el.querySelector('app-iep-calendar ul'))).toContain('Spring break');
      expect(page.el.textContent).not.toContain('iep.print.calendar.isCut');
    });

    it('has weeks as wide in the last, shorter table as in the first', async () => {
      const page = await openPrinted({ calendar: { ...calendar, weeks: weeks(45) } });
      const widths = tables(page).map((table) => {
        const whole = Number(table.style.getPropertyValue('--of-first'));
        const names = parseFloat(table.querySelector<HTMLElement>('thead th')!.style.inlineSize);
        const count = table.querySelectorAll('thead .week').length;
        return { whole, names: whole * names, week: (whole * (100 - names)) / count };
      });
      expect(widths[0]).toEqual({ whole: 1, names: 20, week: 4 });
      for (const { names, week } of widths) {
        expect(names).toBeCloseTo(20);
        expect(week).toBeCloseTo(4);
      }
      // 20 for the names, and 5 weeks of 4.
      expect(widths[2].whole).toBeCloseTo(0.4);
    });

    it('has the number of the sessions with a day in place of the mark, and says what it means', async () => {
      const [speechRow] = calendar.sessionServices;
      // In week 2, in the week without school, after the last week of the service, after the end of the IEP and in week 21.
      const sessions = Array.from(
        { length: 21 },
        (_, i) => ({ 1: 2, 2: 1, 5: 1, 16: 3, 20: 4 })[i] ?? 0,
      );
      const page = await openPrinted({
        calendar: {
          ...calendar,
          weeks: weeks(21, 15),
          sessionServices: [{ ...speechRow, sessions }],
        },
      });
      const [first, second] = tables(page);
      expect(marks(first, 'Speech therapy')).toBe('|2|1|●||1||||||||||×|3|×|×|×');
      expect(marks(second, 'Speech therapy')).toBe('4');
      // The other rows have their marks.
      expect(marks(first, 'Reads ten words')).toMatch(/^●\|●\|–\|●/);
      expect(first.textContent).toContain('iep.print.calendar.sessions 2');
      expect(page.el.querySelector('app-iep-calendar .legend')!.textContent).toContain(
        'iep.print.calendar.marks.sessions',
      );
    });

    it('does not speak of numbers while no session has a day', async () => {
      const page = await openPrinted();
      expect(page.el.textContent).not.toContain('iep.print.calendar.marks.sessions');
    });

    it('goes on in further tables, and says when it is cut', async () => {
      const page = await openPrinted({
        calendar: { ...calendar, weeks: weeks(45), isCut: true, supportServices: [] },
      });
      const counts = tables(page).map((t) => t.querySelectorAll('thead .week').length);
      expect(counts).toEqual([20, 20, 5]);
      expect(words(tables(page)[1].querySelector('thead .week'))).toContain('21');
      expect(page.el.textContent).toContain('iep.print.calendar.isCut');
      expect(page.el.textContent).not.toContain('iep.print.calendar.groups.supportServices');
    });
  });

  it('keeps the number of the sheet left to right in Arabic too', async () => {
    const page = await openPrinted();
    await TestBed.inject(LanguageService).use('ar');
    localStorage.removeItem('masara.lang');
    await page.render();
    expect(sheetRules()).toMatch(/@top-center [^}]*direction: rtl/);
    expect(sheetRules()).toMatch(/@bottom-center [^}]*direction: ltr/);
  });

  it('is in a log that is read when it is opened', async () => {
    const page = await openPlan(completed);
    page.http.expectNone(PRINTINGS);
    await page.click(page.button('iep.print.log.show'));
    page.http.expectOne(PRINTINGS).flush([{ printedBy: sara, printedAt: '2026-04-02T08:00:00Z' }]);
    await page.render();
    expect(words(dialog())).toContain('iep.print.log.title');
    expect(words(dialog())).toContain('Sara');
    expect(words(dialog())).toContain('02/04/2026 11:00');
  });

  it('leaves out the optional sections with nothing written', async () => {
    const page = await openPrinted({
      iep: {
        ...onPaper.iep,
        sections: {
          ...noSections,
          familyRole: { ...noSections.familyRole, guidance: 'Praise him' },
        },
      },
    });
    expect(words(page.el.querySelector('.family-role'))).toContain('Praise him');
    expect(page.el.querySelector('.behaviour-plan, .transition-plan')).toBeNull();
  });
});
