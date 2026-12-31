import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { NotificationService } from '@core';
import { expectFocusWaitsOn } from '@shared/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ResponseTime } from '../data-access/models';
import { buttonIn, render } from '../testing';
import { ResponseTimeDialog } from './response-time-dialog';

const INVALID = 'conversations.responseTime.invalid';

describe('ResponseTimeDialog', () => {
  async function open(
    options: {
      workingDays?: number | null;
      read?: () => Observable<ResponseTime>;
      set?: () => Observable<ResponseTime>;
    } = {},
  ) {
    const { workingDays = 2 } = options;
    const read = vi.fn(options.read ?? (() => of({ workingDays, version: 7 })));
    const set = vi.fn(options.set ?? (() => of({ workingDays, version: 8 })));
    const ref = { close: vi.fn(), disableClose: false };
    const screen = await render(ResponseTimeDialog, {
      api: { responseTime: read, setResponseTime: set },
      providers: [{ provide: MatDialogRef, useValue: ref }],
    });
    const { el } = screen;
    return {
      ...screen,
      read,
      set,
      ref,
      field: () => el.querySelector<HTMLInputElement>('#working-days')!,
      fieldError: () => el.querySelector('app-form-field [role="alert"]')?.textContent,
      save: () => buttonIn(el, 'common.save') as HTMLButtonElement,
    };
  }

  it('shows the current value, that it is for the whole school, and what empty means', async () => {
    const { el, field } = await open();
    expect(field().value).toBe('2');
    expect(el.textContent).toContain('conversations.responseTime.wholeSchool');
    expect(el.textContent).toContain('conversations.responseTime.hint');
    // It may be left empty.
    expect(el.querySelector('.required')).toBeNull();
  });

  it('shows an empty field when none is set', async () => {
    const { field } = await open({ workingDays: null });
    expect(field().value).toBe('');
  });

  it.each([
    ['5', 5],
    [' 10 ', 10],
    ['٣', 3],
    ['999999999', 999_999_999],
    ['', null],
    ['  ', null],
  ])(
    'saves "%s" with the version that was read, says so and closes',
    async (typed, workingDays) => {
      const { set, ref, type, submit } = await open();
      type('#working-days', typed);
      await submit();
      expect(set).toHaveBeenCalledExactlyOnceWith(workingDays, 7);
      expect(ref.close).toHaveBeenCalledExactlyOnceWith(true);
      expect(TestBed.inject(NotificationService).notifications().at(-1)!.messageKey).toBe(
        'conversations.responseTime.saved',
      );
    },
  );

  it('sends version 0 for the first save', async () => {
    const { set, submit } = await open({ read: () => of({ workingDays: 2, version: 0 }) });
    await submit();
    expect(set).toHaveBeenCalledExactlyOnceWith(2, 0);
  });

  it('follows the direction of the page in the field', async () => {
    const { field } = await open();
    expect(field().hasAttribute('dir')).toBe(false);
  });

  it.each([
    ...['0', '-1', '1.5', '2,5', 'two', '1e3'],
    // More than the API can take.
    ...['1000000000', '99999999999'],
  ])('refuses "%s" at the field', async (typed) => {
    const { set, type, submit, fieldError } = await open();
    type('#working-days', typed);
    await submit();
    expect(fieldError()).toBe(INVALID);
    expect(set).not.toHaveBeenCalled();
  });

  it.each([
    [
      'names the field',
      {
        code: 'validation.failed',
        errors: [{ field: 'workingDays', code: 'validation.out_of_range' }],
      },
      'validation.out_of_range',
    ],
    ['names no field', { code: 'unexpected' }, INVALID],
  ])('shows a 400 of the API at the field when it %s', async (_, problem, key) => {
    const { el, ref, type, submit, settle, fieldError } = await open({
      set: () => throwError(() => ({ status: 400, title: '', ...problem })),
    });
    type('#working-days', '4');
    await submit();
    expect(fieldError()).toBe(key);
    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(ref.close).not.toHaveBeenCalled();

    type('#working-days', '3');
    await settle();
    expect(fieldError()).toBeUndefined();
  });

  it.each([
    [
      403,
      'conversations.response_time.not_allowed',
      'conversations.errors.response_time.not_allowed',
    ],
    [503, 'unexpected', 'errors.unavailable'],
  ])('says why it was not saved (%i), and keeps what was typed', async (status, code, key) => {
    const { el, ref, type, submit, field, save } = await open({
      set: () => throwError(() => ({ status, code, title: '' })),
    });
    type('#working-days', '4');
    await submit();
    expect(el.querySelector('.alert')!.textContent).toBe(key);
    expect(field().value).toBe('4');
    expect(save().disabled).toBe(false);
    expect(save().getAttribute('aria-disabled')).toBeNull();
    expect(ref.disableClose).toBe(false);
    expect(ref.close).not.toHaveBeenCalled();
  });

  describe('when someone else changed it meanwhile', () => {
    const CHANGED = 'conversations.responseTime.changedMeanwhile';
    const conflict = () =>
      throwError(() => ({ status: 409, code: 'common.concurrency_conflict', title: '' }));
    const unavailable = () => throwError(() => ({ status: 503, code: 'unexpected', title: '' }));
    const theirs = () => of({ workingDays: 9, version: 8 });

    it('shows their value and says so, and the next save has the new version', async () => {
      const { el, read, set, ref, type, submit, field, save } = await open({
        read: vi.fn(theirs).mockReturnValueOnce(of({ workingDays: 2, version: 7 })),
        set: vi.fn(() => of({ workingDays: 5, version: 9 })).mockReturnValueOnce(conflict()),
      });
      type('#working-days', '4');
      await submit();
      expect(set).toHaveBeenLastCalledWith(4, 7);
      expect(read).toHaveBeenCalledTimes(2);
      expect(field().value).toBe('9');
      expect(el.querySelector('.alert')!.textContent).toBe(CHANGED);
      expect(save().disabled).toBe(false);
      expect(save().getAttribute('aria-disabled')).toBeNull();
      expect(ref.disableClose).toBe(false);
      expect(ref.close).not.toHaveBeenCalled();

      type('#working-days', '5');
      await submit();
      expect(set).toHaveBeenLastCalledWith(5, 8);
      expect(ref.close).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('cannot be saved until their value is known, and still says so after trying again', async () => {
      const { el, set, submit, press, field, save } = await open({
        read: vi
          .fn(theirs)
          .mockReturnValueOnce(of({ workingDays: 2, version: 7 }))
          .mockReturnValueOnce(unavailable()),
        set: conflict,
      });
      await submit();
      expect(el.querySelector('.alert')!.textContent).toBe('errors.unavailable');
      expect(save().disabled).toBe(true);
      await submit();
      expect(set).toHaveBeenCalledTimes(1);

      await press('conversations.retry');
      expect(field().value).toBe('9');
      expect(el.querySelector('.alert')!.textContent).toBe(CHANGED);
    });
  });

  describe('the focus', () => {
    const refused = (status: number, code = 'unexpected') => ({ status, code, title: '' });

    it('goes to the field after a 400', async () => {
      const { submit, field, save } = await open({ set: () => throwError(() => refused(400)) });
      save().focus();
      await submit();
      expect(document.activeElement).toBe(field());
    });

    it('goes to Try again when reading failed', async () => {
      const { el } = await open({ read: () => throwError(() => refused(503)) });
      expect(document.activeElement).toBe(buttonIn(el, 'conversations.retry'));
    });

    it.each([
      [403, 'conversations.response_time.not_allowed'],
      [409, 'common.concurrency_conflict'],
      [503, 'unexpected'],
    ])('stays on Save, which can be pressed again once it failed (%i)', async (status, code) => {
      const answers = [new Subject<ResponseTime>(), new Subject<ResponseTime>()];
      const { set, settle, save } = await open({ set: () => answers[set.mock.calls.length - 1] });
      save().focus();
      save().click();
      await settle();
      expectFocusWaitsOn('common.save');
      save().click();
      expect(set).toHaveBeenCalledTimes(1);

      answers[0].error(refused(status, code));
      await settle();
      expect(document.activeElement).toBe(save());
      save().click();
      expect(set).toHaveBeenCalledTimes(2);
    });

    it('stays on Save also while the value of somebody else is read', async () => {
      const read = vi
        .fn(() => new Subject<ResponseTime>() as Observable<ResponseTime>)
        .mockReturnValueOnce(of({ workingDays: 2, version: 7 }));
      const { set, settle, save } = await open({
        read,
        set: () => throwError(() => refused(409, 'common.concurrency_conflict')),
      });
      save().focus();
      save().click();
      await settle();
      expectFocusWaitsOn('common.save');
      save().click();
      expect(set).toHaveBeenCalledTimes(1);
    });

    it.each([
      [403, 'conversations.response_time.not_allowed'],
      [409, 'common.concurrency_conflict'],
      [503, 'unexpected'],
    ])('stays in the field when it was there and saving failed (%i)', async (status, code) => {
      const { submit, field } = await open({ set: () => throwError(() => refused(status, code)) });
      field().focus();
      await submit();
      expect(document.activeElement).toBe(field());
    });
  });

  it('sets nothing when it is closed before the current value is known', async () => {
    const answered = new Subject<ResponseTime>();
    const { fixture } = await open({ read: () => answered });
    const { form } = fixture.componentInstance as unknown as { form: FormGroup };
    fixture.destroy();
    expect(answered.observed).toBe(false);
    expect(() => answered.next({ workingDays: 9, version: 8 })).not.toThrow();
    expect(form.value).toEqual({ workingDays: '' });
  });

  it('is saved once, and stays open until it is answered', async () => {
    const { el, set, ref, submit, save } = await open({ set: () => new Subject<ResponseTime>() });
    await submit();
    await submit();
    expect(set).toHaveBeenCalledTimes(1);
    expect(save().getAttribute('aria-disabled')).toBe('true');
    const cancel = buttonIn(el, 'common.cancel')!;
    expect(cancel.getAttribute('aria-disabled')).toBe('true');
    cancel.click();
    expect(ref.close).not.toHaveBeenCalled();
    expect(ref.disableClose).toBe(true);
  });

  it('cannot be saved before the current value is known, and reads it again when that failed', async () => {
    const responseTime = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })))
      .mockReturnValue(of({ workingDays: 2, version: 7 }));
    const { el, press } = await render(ResponseTimeDialog, {
      api: { responseTime },
      providers: [{ provide: MatDialogRef, useValue: { close: vi.fn() } }],
    });
    expect(el.querySelector('.alert')!.textContent).toBe('errors.unavailable');
    expect(el.querySelector('#working-days')).toBeNull();
    expect((buttonIn(el, 'common.save') as HTMLButtonElement).disabled).toBe(true);

    await press('conversations.retry');
    expect(el.querySelector('.alert')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('#working-days')!.value).toBe('2');
  });
});
