import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { NotificationService } from '@core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ResponseTime } from '../data-access/models';
import { buttonIn, render } from '../testing';
import { ResponseTimeDialog } from './response-time-dialog';

const INVALID = 'conversations.responseTime.invalid';

describe('ResponseTimeDialog', () => {
  async function open(
    options: { workingDays?: number | null; set?: () => Observable<ResponseTime> } = {},
  ) {
    const { workingDays = 2 } = options;
    const set = vi.fn(options.set ?? (() => of({ workingDays })));
    const ref = { close: vi.fn(), disableClose: false };
    const screen = await render(ResponseTimeDialog, {
      api: { responseTime: () => of({ workingDays }), setResponseTime: set },
      providers: [{ provide: MatDialogRef, useValue: ref }],
    });
    const { el } = screen;
    return {
      ...screen,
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
    ['', null],
    ['  ', null],
  ])('saves "%s", says so and closes', async (typed, workingDays) => {
    const { set, ref, type, submit } = await open();
    type('#working-days', typed);
    await submit();
    expect(set).toHaveBeenCalledExactlyOnceWith(workingDays);
    expect(ref.close).toHaveBeenCalledExactlyOnceWith(true);
    expect(TestBed.inject(NotificationService).notifications().at(-1)!.messageKey).toBe(
      'conversations.responseTime.saved',
    );
  });

  it.each(['0', '-1', '1.5', '2,5', 'two', '1e3'])('refuses "%s" at the field', async (typed) => {
    const { set, type, submit, fieldError } = await open();
    type('#working-days', typed);
    await submit();
    expect(fieldError()).toBe(INVALID);
    expect(set).not.toHaveBeenCalled();
  });

  it.each([
    [
      'names the field',
      { code: 'validation.failed', errors: [{ field: 'workingDays', code: 'x.min' }] },
    ],
    ['names no field', { code: 'unexpected' }],
  ])('shows a 400 of the API at the field when it %s', async (_, problem) => {
    const { el, ref, type, submit, settle, fieldError } = await open({
      set: () => throwError(() => ({ status: 400, title: '', ...problem })),
    });
    type('#working-days', '99999999999');
    await submit();
    expect(fieldError()).toBe(INVALID);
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
    [409, 'common.concurrency_conflict', 'conversations.responseTime.changedMeanwhile'],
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
    expect(ref.disableClose).toBe(false);
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('is saved once, and stays open until it is answered', async () => {
    const { el, set, ref, submit, save } = await open({ set: () => new Subject<ResponseTime>() });
    await submit();
    await submit();
    expect(set).toHaveBeenCalledTimes(1);
    expect(save().disabled).toBe(true);
    expect((buttonIn(el, 'common.cancel') as HTMLButtonElement).disabled).toBe(true);
    expect(ref.disableClose).toBe(true);
  });

  it('cannot be saved before the current value is known, and reads it again when that failed', async () => {
    const responseTime = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 503, code: 'unexpected', title: '' })))
      .mockReturnValue(of({ workingDays: 2 }));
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
