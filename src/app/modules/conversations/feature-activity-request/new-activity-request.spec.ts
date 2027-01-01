import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { ActivityOffer } from '../data-access/models';
import {
  activityOffer,
  activityRequest,
  openedFromAnotherPage,
  pageOf,
  pagesAbove,
  render,
  student,
} from '../testing';
import { NewActivityRequest } from './new-activity-request';

describe('NewActivityRequest', () => {
  async function setUp(
    options: {
      send?: ReturnType<typeof vi.fn>;
      offer?: () => unknown;
      studentId?: string | null;
      students?: ReturnType<typeof vi.fn>;
    } = {},
  ) {
    const requestActivities = options.send ?? vi.fn(() => of(activityRequest));
    const offer = vi.fn(options.offer ?? (() => of(activityOffer)));
    const screen = await render(NewActivityRequest, {
      api: { activityOffer: offer, requestActivities, students: options.students },
      inputs: options.studentId === null ? {} : { studentId: options.studentId ?? 's1' },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const tick = async (index: number) => {
      screen.el.querySelectorAll<HTMLElement>('mat-checkbox input')[index].click();
      await screen.settle();
    };
    return { ...screen, requestActivities, offer, navigate, tick };
  }
  const alerts = (el: HTMLElement) =>
    [...el.querySelectorAll('[role="alert"]')].map((a) => a.textContent!.trim());

  it('draws grey fields until the offer is read', async () => {
    const { el } = await setUp({ offer: () => NEVER });
    expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('stands under the branch inbox', async () => {
    const { el } = await setUp();
    expect(pagesAbove(el)).toEqual([['nav.branchInbox', '/conversations/inbox']]);
  });

  it('offers what the IEP has for the family, and marks what the catalog suggests', async () => {
    const { el, offer } = await setUp();

    expect(offer).toHaveBeenCalledExactlyOnceWith('s1');
    expect(el.querySelector('.student')!.textContent).toContain('Layan Ahmed');
    const items = [...el.querySelectorAll('form li')];
    expect(items.map((i) => i.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'Names thingsName things at dinner',
      'Looks at peopleconversations.activityRequest.suggestedLook at him',
    ]);
  });

  it('sends what is ticked, in the words of the Supervisor, with or without a date', async () => {
    const { type, submit, tick, requestActivities, navigate } = await setUp();
    type('#request-title', ' This week ');
    await tick(0);
    await tick(1);
    type('#instruction-en-1', ' Look at him five times ');
    type('#due-on-1', '2026-12-30');
    await submit();

    expect(requestActivities).toHaveBeenCalledExactlyOnceWith({
      studentId: 's1',
      title: 'This week',
      message: '',
      activities: [
        {
          sourceId: 'p1',
          instruction: { ar: 'سموا الأشياء على العشاء', en: 'Name things at dinner' },
          dueOn: null,
        },
        {
          sourceId: 'o1',
          instruction: { ar: null, en: 'Look at him five times' },
          dueOn: '2026-12-30',
        },
      ],
    });
    expect(navigate).toHaveBeenCalledWith(['/conversations', 'c1'], { replaceUrl: true });
  });

  it('leads back to where it was opened from, and to the inbox when it was the first page', async () => {
    const { press, navigate } = await setUp();
    const back = vi.spyOn(TestBed.inject(Location), 'back');
    await press('common.cancel');
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/conversations/inbox']);
    expect(back).not.toHaveBeenCalled();

    openedFromAnotherPage();
    await press('common.cancel');
    expect(back).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('needs a title and one activity, an instruction, and a date from today', async () => {
    const { el, type, submit, tick, requestActivities } = await setUp();
    await submit();
    expect(alerts(el)).toEqual(['validation.required', 'conversations.activityRequest.chooseOne']);

    type('#request-title', 'This week');
    await tick(1);
    type('#instruction-en-1', '  ');
    type('#due-on-1', '2026-12-26');
    await submit();
    expect(alerts(el)).toEqual([
      'conversations.activityRequest.oneLanguage',
      'conversations.activityRequest.datePassed',
    ]);
    expect(requestActivities).not.toHaveBeenCalled();
  });

  it('puts a refusal of the API on the field of the activity it is about', async () => {
    const send = vi.fn(() =>
      throwError(() => ({
        status: 400,
        code: 'validation.failed',
        errors: [
          {
            field: 'activities[0].dueOn',
            code: 'conversations.activity_requests.date_passed',
            detail: '',
          },
        ],
      })),
    );
    const { el, type, submit, tick } = await setUp({ send });
    type('#request-title', 'This week');
    // The second of the offer is the first that is sent.
    await tick(1);
    await submit();
    expect(el.querySelector('.date [role="alert"]')!.textContent).toBe(
      'conversations.activityRequest.datePassed',
    );
  });

  it('reads the offer again when the IEP changed meanwhile, and keeps what is still in it', async () => {
    const offers: ActivityOffer[] = [
      activityOffer,
      { ...activityOffer, activities: [activityOffer.activities[1]] },
    ];
    const send = vi.fn(() =>
      throwError(() => ({
        status: 409,
        code: 'conversations.activity_requests.not_offered',
      })),
    );
    const { el, type, submit, tick } = await setUp({ send, offer: () => of(offers.shift()) });
    type('#request-title', 'This week');
    await tick(0);
    await tick(1);
    type('#instruction-en-1', 'My words');
    await submit();

    expect(alerts(el)).toEqual(['conversations.errors.activity_requests.not_offered']);
    expect(el.querySelectorAll('form li')).toHaveLength(1);
    expect(el.querySelector<HTMLTextAreaElement>('#instruction-en-0')!.value).toBe('My words');
    expect(el.querySelector<HTMLInputElement>('#request-title')!.value).toBe('This week');
  });

  it('says why there is nothing to send', async () => {
    const { el } = await setUp({
      offer: () =>
        throwError(() => ({ status: 409, code: 'conversations.activity_requests.no_active_iep' })),
    });
    expect(alerts(el)).toEqual(['conversations.errors.activity_requests.no_active_iep']);
    expect(el.querySelector('form')).toBeNull();
  });

  it('asks for a student of the branch when it is opened without one', async () => {
    const students = vi.fn(() => of(pageOf({ ...student, studentNumber: 'RA-1' })));
    const { el, offer, settle } = await setUp({ studentId: null, students });
    expect(offer).not.toHaveBeenCalled();

    const field = el.querySelector<HTMLInputElement>('#request-student')!;
    field.dispatchEvent(new Event('focusin'));
    field.dispatchEvent(new Event('focus'));
    await settle();
    expect(students).toHaveBeenCalledWith('ruh', '', 20);
    const option = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-option');
      expect(found?.textContent).toContain('Layan Ahmed');
      return found!;
    });
    option.click();
    await settle();
    expect(offer).toHaveBeenCalledExactlyOnceWith('s1');
    expect(el.querySelectorAll('form li')).toHaveLength(2);
  });

  it('offers no student from the first key until the answer', async () => {
    const answers = [of(pageOf({ ...student, studentNumber: 'RA-1' })), NEVER];
    const students = vi.fn(() => answers.shift());
    const { el, type, settle } = await setUp({ studentId: null, students });
    const field = el.querySelector<HTMLInputElement>('#request-student')!;
    field.dispatchEvent(new Event('focusin'));
    field.dispatchEvent(new Event('focus'));
    await settle();
    const texts = () =>
      [...document.querySelectorAll('mat-option')].map((o) => o.textContent!.trim());
    expect(texts()).toEqual(['Layan Ahmed · RA-1']);

    type('#request-student', 'You');
    await settle();
    expect(texts()).toEqual(['common.searching']);
    await vi.waitFor(() => expect(students).toHaveBeenLastCalledWith('ruh', 'You', 20));
    await settle();
    expect(texts()).toEqual(['common.searching']);
  });

  it('searches the students again when that failed, and puts the focus back in the field', async () => {
    const students = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected' })))
      .mockReturnValue(of(pageOf({ ...student, studentNumber: 'RA-1' })));
    const { el, settle } = await setUp({ studentId: null, students });
    const field = el.querySelector<HTMLInputElement>('#request-student')!;
    field.dispatchEvent(new Event('focus'));
    await settle();
    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await settle();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(students).toHaveBeenCalledTimes(2);
  });
});
