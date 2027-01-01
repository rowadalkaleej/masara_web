import { loadTimeOffAdder } from '@modules/education';
import { IP } from './data-access/permissions';
import { PAGE, REFUSED, openClassSchedule, words } from './testing/open-class-schedule';
import { THURSDAY, WEDNESDAY, header, mona, salem, speech, week } from './testing/schedule-data';

const LIST = '/to-reschedule';
const TIME_OFF = '/api/v1/branches/ruh/time-off';
const PEOPLE = '/api/v1/iep/branches/ruh/absences/teachers';
const BUTTON = 'education.scheduling.addTimeOff';
const DAYS_OFF = 'education.branch_calendar.manage';
const ABSENCES = 'iep.absences.manage';

const waiting = {
  sessionId: 'x1',
  iepId: 'i1',
  student: salem,
  service: speech,
  day: THURSDAY,
  priority: 'High',
  minutes: 45,
  teacher: mona,
  reasons: [{ code: 'DayOff', dayOffNameAr: 'مطر', dayOffNameEn: 'Rain' }],
  waitingSince: WEDNESDAY,
  version: 7,
};

describe('an absence or a day off, from the Class Schedule', () => {
  async function open(permissions: string[], url = PAGE, shown = week) {
    const p = await openClassSchedule({
      url,
      week: shown,
      permissions: [IP.classSchedulesManage, ...permissions],
    });
    if (url === PAGE) await p.answer('GET', LIST, []);
    const field = (id: string) => p.dialog()!.querySelector<HTMLInputElement>(`#time-off-${id}`);
    return {
      ...p,
      field,
      type: (id: string, value: string) => {
        const input = field(id)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      },
      /** The dialog is code of another module, which loads by itself. */
      openSheet: async () => {
        await p.click(p.button(BUTTON));
        await vi.waitFor(async () => {
          await p.render();
          expect(p.dialog()).not.toBeNull();
        });
      },
      save: () => p.click(p.buttonIn(p.dialog()!, 'common.save')),
    };
  }

  it('is a day off for the whole branch, after which the week and what needs rescheduling are read again', async () => {
    const p = await open([DAYS_OFF, ABSENCES]);
    await p.openSheet();
    // First who, and only then what belongs to the choice.
    expect(p.field('name-ar')).toBeNull();
    await p.click(p.dialog()!.querySelector('input[value="daysOff"]'));
    p.type('name-ar', 'مطر');
    p.type('name-en', 'Rain');
    p.type('start', THURSDAY);
    await p.save();
    const request = p.http.expectOne(TIME_OFF);
    expect(request.request.body).toEqual({
      wholeBranch: true,
      nameAr: 'مطر',
      nameEn: 'Rain',
      startDate: THURSDAY,
    });
    p.none('GET');
    request.flush({});
    await p.dialogGone();

    await p.answer('GET', '', {
      ...week,
      days: week.days.map((d) =>
        d.date === THURSDAY ? { ...d, dayOffNameAr: 'مطر', dayOffNameEn: 'Rain' } : d,
      ),
    });
    await p.answer('GET', LIST, [waiting]);
    expect(words(p.el.querySelector('app-week-register thead'))).toContain('Rain');
    expect(words(p.el.querySelector('app-rescheduling-card'))).toContain('Salem');
    expect(p.toasts()).toContain('education.scheduling.daysOff.added');
  });

  it('is an absence for one person, and does not ask who when nothing else is allowed', async () => {
    const p = await open([ABSENCES]);
    await p.openSheet();
    expect(p.dialog()!.querySelector('mat-radio-group')).toBeNull();
    p.http
      .expectOne((r) => r.url === PEOPLE)
      .flush({
        items: [{ id: 'u5', fullName: 'منى', fullNameEn: 'Mona' }],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });
    await p.render();
    p.field('person')!.dispatchEvent(new Event('focusin'));
    await p.render();
    await p.click(document.querySelector('mat-option'));
    p.type('start', THURSDAY);
    await p.save();
    const request = p.http.expectOne(TIME_OFF);
    expect(request.request.body).toEqual({ teacherId: 'u5', startDate: THURSDAY });
    request.flush({});
    await p.dialogGone();
    p.asked('GET');
    p.asked('GET', LIST);
  });

  it('is only a day off for who may add nothing else', async () => {
    const p = await open([DAYS_OFF]);
    await p.openSheet();
    expect(p.dialog()!.querySelector('mat-radio-group')).toBeNull();
    expect(p.field('name-ar')).not.toBeNull();
    expect(p.field('person')).toBeNull();
  });

  it('has no button for who may add neither', async () => {
    const p = await open([]);
    expect(p.button(BUTTON)).toBeUndefined();
  });

  it('stays open with the reason when the API refuses it, and the week is not read again', async () => {
    const p = await open([DAYS_OFF]);
    await p.openSheet();
    p.type('name-ar', 'مطر');
    p.type('name-en', 'Rain');
    p.type('start', THURSDAY);
    await p.save();
    p.http.expectOne(TIME_OFF).flush({ code: 'education.days_off.overlap' }, REFUSED(409));
    await p.render();
    expect(words(p.dialog()!.querySelector('[role=alert]'))).toBe(
      'education.errors.days_off.overlap',
    );
    await p.click(p.buttonIn(p.dialog()!, 'common.cancel'));
    await p.dialogGone();
    p.none('GET');
    p.none('GET', LIST);
  });

  it('has no button in the month, where nobody would see what an absence breaks', async () => {
    const p = await open([DAYS_OFF, ABSENCES], `${PAGE}?view=month&month=2026-04`);
    await p.answer('GET', '/months/2026-04', { today: WEDNESDAY, days: [], weeks: [] });
    expect(p.button(BUTTON)).toBeUndefined();
    await p.click(p.button('iep.classSchedule.view.week'));
    expect(p.button(BUTTON)).toBeDefined();
  });

  it('takes away what the page said of an earlier change', async () => {
    const p = await open([DAYS_OFF], PAGE, {
      ...week,
      schedule: { ...header, nextStep: 'CopyPreviousWeek' },
    });
    const says = () => words(p.el.querySelector('.alert-warning'));
    await p.click(p.el.querySelector('.next-step button'));
    await p.answer('POST', '/copy', { code: 'common.concurrency_conflict' }, 409);
    expect(says()).toBe('iep.classSchedule.changedMeanwhile');
    await p.openSheet();
    expect(says()).toBe('');
  });

  describe('in another branch', () => {
    it('is saved for the branch that is shown', async () => {
      const p = await open([DAYS_OFF]);
      p.context.setActiveBranch('jed');
      await p.render();
      await p.openSheet();
      p.type('name-ar', 'مطر');
      p.type('name-en', 'Rain');
      p.type('start', THURSDAY);
      await p.save();
      p.http.expectNone(TIME_OFF);
      p.http.expectOne('/api/v1/branches/jed/time-off').flush({});
      await p.dialogGone();
    });

    it('does not open when the branch was switched before its code was there', async () => {
      const p = await open([DAYS_OFF]);
      p.button(BUTTON)!.click();
      p.context.setActiveBranch('jed');
      await loadTimeOffAdder();
      await p.render();
      expect(p.dialog()).toBeNull();
      // The button of the other branch works.
      await p.openSheet();
    });
  });
});
