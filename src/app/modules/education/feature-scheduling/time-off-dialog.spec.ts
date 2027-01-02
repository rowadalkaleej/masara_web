import { Subject, of, throwError } from 'rxjs';
import { TimeOffKind } from '../data-access/time-off';
import { RenderOptions, alertsIn, noura, pageOf, refusal, render } from './testing';
import { TimeOffDialog } from './time-off-dialog';

const START = '#time-off-start';
const END = '#time-off-end';
const NAME = '#time-off-name-ar';
const NAME_EN = '#time-off-name-en';
const PERSON = '#time-off-person';

async function open(
  api: NonNullable<RenderOptions['api']> = {},
  kinds: TimeOffKind[] = ['daysOff', 'absences'],
) {
  const screen = await render(TimeOffDialog, { api, data: { branchId: 'ruh', kinds } });
  const { el, settle, type } = screen;
  const people = () => [...document.querySelectorAll<HTMLElement>('mat-option')];
  const openList = async () => {
    el.querySelector(PERSON)!.dispatchEvent(new Event('focusin'));
    await settle();
  };
  return {
    ...screen,
    people,
    openList,
    who: async (kind: TimeOffKind) => {
      el.querySelector<HTMLInputElement>(`mat-radio-button input[value="${kind}"]`)!.click();
      await settle();
    },
    chooseFirst: async () => {
      await openList();
      people()[0].click();
      await settle();
    },
    search: async (text: string) => {
      await openList();
      type(PERSON, text);
      await vi.waitFor(
        async () => {
          await settle();
          expect(people().map((o) => o.textContent!.trim())).not.toContain('common.searching');
        },
        { timeout: 4000 },
      );
      expect(api.absencePeople).toHaveBeenLastCalledWith('ruh', text);
    },
  };
}

describe('TimeOffDialog', () => {
  it('adds a day off of the whole branch for one day', async () => {
    const addTimeOff = vi.fn(() => of({}));
    const { who, type, submit, ref } = await open({ addTimeOff });
    await who('daysOff');
    type(NAME, ' اليوم الوطني ');
    type(NAME_EN, ' National Day ');
    type(START, '2026-09-23');
    await submit();
    const names = { nameAr: 'اليوم الوطني', nameEn: 'National Day' };
    const oneDay = { wholeBranch: true, ...names, startDate: '2026-09-23' };
    expect(addTimeOff).toHaveBeenCalledExactlyOnceWith('ruh', oneDay);
    expect(ref.close).toHaveBeenCalledExactlyOnceWith('daysOff');
  });

  it('adds a day off for a range', async () => {
    const addTimeOff = vi.fn(() => of({}));
    const { who, type, submit } = await open({ addTimeOff });
    await who('daysOff');
    type(NAME, 'العيد');
    type(NAME_EN, 'Eid');
    type(START, '2027-03-09');
    type(END, '2027-03-13');
    await submit();
    expect(addTimeOff).toHaveBeenCalledExactlyOnceWith('ruh', {
      wholeBranch: true,
      nameAr: 'العيد',
      nameEn: 'Eid',
      startDate: '2027-03-09',
      endDate: '2027-03-13',
    });
  });

  it('marks a person absent, found by a search, without asking for a name', async () => {
    const addTimeOff = vi.fn(() => of({}));
    const absencePeople = vi.fn(() => of(pageOf(noura)));
    const { el, who, search, chooseFirst, type, submit, ref } = await open({
      addTimeOff,
      absencePeople,
    });
    expect(absencePeople).not.toHaveBeenCalled();
    await who('absences');
    expect(el.querySelector(NAME)).toBeNull();
    expect(absencePeople).toHaveBeenLastCalledWith('ruh', '');
    await search('Nou');
    expect(absencePeople).toHaveBeenLastCalledWith('ruh', 'Nou');
    await chooseFirst();
    expect(el.querySelector<HTMLInputElement>(PERSON)!.value).toBe('Noura Saad');
    type(START, '2027-01-10');
    type(END, '2027-01-12');
    await submit();
    expect(addTimeOff).toHaveBeenCalledExactlyOnceWith('ruh', {
      teacherId: 'u1',
      startDate: '2027-01-10',
      endDate: '2027-01-12',
    });
    expect(ref.close).toHaveBeenCalledExactlyOnceWith('absences');
  });

  it('asks who, for the day, and then for both names', async () => {
    const addTimeOff = vi.fn();
    const { el, who, submit } = await open({ addTimeOff });
    await submit();
    expect(alertsIn(el)).toEqual(['validation.required', 'validation.required']);
    await who('daysOff');
    await submit();
    for (const name of [NAME, NAME_EN]) {
      expect(alertsIn(el.querySelector(name)!.closest('app-form-field')!)).toEqual([
        'validation.required',
      ]);
    }
    expect(addTimeOff).not.toHaveBeenCalled();
  });

  it('takes no person who was typed and not chosen', async () => {
    const addTimeOff = vi.fn();
    const { el, who, type, submit } = await open({ addTimeOff });
    await who('absences');
    type(PERSON, 'Noura');
    type(START, '2027-01-10');
    await submit();
    expect(alertsIn(el)).toEqual(['education.scheduling.timeOff.choosePerson']);
    expect(addTimeOff).not.toHaveBeenCalled();
  });

  it.each<[TimeOffKind, string, string]>([
    ['daysOff', NAME, PERSON],
    ['absences', PERSON, NAME],
  ])('does not ask who when only %s may be added', async (kind, shown, hidden) => {
    const { el } = await open({}, [kind]);
    expect(el.querySelector('mat-radio-group')).toBeNull();
    expect(el.querySelector(shown)).not.toBeNull();
    expect(el.querySelector(hidden)).toBeNull();
  });

  it('refuses an end before the start, until the start is changed', async () => {
    const addTimeOff = vi.fn(() => of({}));
    const { el, who, type, settle, submit } = await open({ addTimeOff });
    await who('daysOff');
    type(NAME, 'Day');
    type(NAME_EN, 'Day');
    type(START, '2027-01-10');
    type(END, '2027-01-09');
    await submit();
    expect(alertsIn(el)).toEqual(['education.scheduling.errors.end_before_start']);
    expect(addTimeOff).not.toHaveBeenCalled();
    type(START, '2027-01-09');
    await settle();
    expect(alertsIn(el)).toEqual([]);
    await submit();
    expect(addTimeOff).toHaveBeenCalledTimes(1);
  });

  it('refuses an end date that is typed in part, and does not add one day instead', async () => {
    const addTimeOff = vi.fn();
    const { el, who, type, submit } = await open({ addTimeOff });
    await who('daysOff');
    type(NAME, 'Day');
    type(NAME_EN, 'Day');
    type(START, '2027-01-10');
    type(END, '12/01');
    await submit();
    expect(alertsIn(el)).toEqual(['validation.date']);
    expect(addTimeOff).not.toHaveBeenCalled();
  });

  it.each([
    ['nameAr', 'validation.too_long', NAME, 'validation.too_long'],
    ['nameEn', 'validation.too_long', NAME_EN, 'validation.too_long'],
    ['startDate', 'validation.required', START, 'validation.required'],
    ['endDate', 'validation.out_of_range', END, 'education.scheduling.errors.end_before_start'],
  ])('shows what the API refuses about %s at its field', async (field, code, selector, key) => {
    const { el, who, type, submit, ref } = await open({
      addTimeOff: () => throwError(() => refusal('validation.failed', 400, field, code)),
    });
    await who('daysOff');
    type(NAME, 'Day');
    type(NAME_EN, 'Day');
    type(START, '2027-01-10');
    await submit();
    expect(alertsIn(el)).toEqual([key]);
    expect(alertsIn(el.querySelector(selector)!.closest('app-form-field')!)).toEqual([key]);
    expect(ref.close).not.toHaveBeenCalled();
  });

  it.each([
    ['education.days_off.overlap', 'education.errors.days_off.overlap'],
    ['organization.branch.inactive', 'education.scheduling.errors.branch_inactive'],
  ])('shows %s, and keeps what was typed', async (code, key) => {
    const { el, who, type, submit, ref } = await open({
      addTimeOff: () => throwError(() => refusal(code)),
    });
    await who('daysOff');
    type(NAME, 'Day');
    type(NAME_EN, 'Day');
    type(START, '2027-01-10');
    await submit();
    expect(alertsIn(el)).toEqual([key]);
    expect(el.querySelector<HTMLInputElement>(NAME)!.value).toBe('Day');
    expect(el.querySelector<HTMLInputElement>(START)!.value).toBe('2027-01-10');
    expect(ref.close).not.toHaveBeenCalled();
    expect(ref.disableClose).toBe(false);
  });

  it('says that the person is already absent on one of the days', async () => {
    const { el, chooseFirst, type, submit, ref } = await open(
      { addTimeOff: () => throwError(() => refusal('iep.absences.overlap')) },
      ['absences'],
    );
    await chooseFirst();
    type(START, '2027-01-10');
    await submit();
    expect(alertsIn(el)).toEqual(['education.scheduling.errors.absence_overlap']);
    expect(el.querySelector('.alert')).not.toBeNull();
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('shows at the person that they are not of this branch', async () => {
    const { el, chooseFirst, type, submit } = await open(
      { addTimeOff: () => throwError(() => refusal('iep.absences.not_teacher', 400)) },
      ['absences'],
    );
    await chooseFirst();
    type(START, '2027-01-10');
    await submit();
    expect(alertsIn(el.querySelector(PERSON)!.closest('app-form-field')!)).toEqual([
      'education.scheduling.errors.not_teacher',
    ]);
  });

  it('says that the search failed, not that nobody matches, and searches again', async () => {
    const absencePeople = vi
      .fn()
      .mockReturnValueOnce(throwError(() => refusal('unexpected', 503)))
      .mockReturnValue(of(pageOf(noura)));
    const { el, openList, press, people } = await open({ absencePeople }, ['absences']);
    await openList();
    expect(alertsIn(el)[0]).toContain('education.scheduling.timeOff.searchFailed');
    expect(people()).toHaveLength(0);
    await press('education.scheduling.retry');
    expect(document.activeElement).toBe(el.querySelector(PERSON));
    expect(alertsIn(el)).toEqual([]);
    expect(absencePeople).toHaveBeenCalledTimes(2);
  });

  it('says when there are more people than are listed, and when nobody matches', async () => {
    const absencePeople = vi
      .fn()
      .mockReturnValueOnce(of({ ...pageOf(noura), totalCount: 40 }))
      .mockReturnValue(of(pageOf()));
    const { openList, search, people } = await open({ absencePeople }, ['absences']);
    await openList();
    expect(people().at(-1)!.textContent).toContain('education.scheduling.timeOff.more');
    await search('zzz');
    expect(people().map((o) => o.textContent!.trim())).toEqual([
      'education.scheduling.timeOff.noMatch',
    ]);
  });

  it('offers nobody from the first key until the answer, and never who an older search found', async () => {
    const [first, older, newer] = [new Subject(), new Subject(), new Subject()];
    const absencePeople = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(older)
      .mockReturnValue(newer);
    const { openList, type, settle, people } = await open({ absencePeople }, ['absences']);
    const texts = () => people().map((o) => o.textContent!.trim());
    await openList();
    expect(texts()).toEqual(['common.searching']);
    first.next(pageOf(noura));
    await settle();
    expect(texts()).toEqual(['Noura Saad']);

    type(PERSON, 'N');
    await settle();
    expect(texts()).toEqual(['common.searching']);
    await vi.waitFor(() => expect(older.observed).toBe(true));
    type(PERSON, 'No');
    await settle();
    expect(older.observed).toBe(false);
    older.next(pageOf(noura));
    await settle();
    expect(texts()).toEqual(['common.searching']);
    await vi.waitFor(() => expect(newer.observed).toBe(true));
    newer.next(pageOf({ ...noura, fullNameEn: 'Nora' }));
    await settle();
    expect(texts()).toEqual(['Nora']);
  });

  it('is saved once, and stays open until it is answered', async () => {
    const addTimeOff = vi.fn(() => new Subject());
    const { who, type, submit, ref } = await open({ addTimeOff });
    await who('daysOff');
    type(NAME, 'Day');
    type(NAME_EN, 'Day');
    type(START, '2027-01-10');
    await submit();
    await submit();
    expect(addTimeOff).toHaveBeenCalledTimes(1);
    expect(ref.disableClose).toBe(true);
  });
});
