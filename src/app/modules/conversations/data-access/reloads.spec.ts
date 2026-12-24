import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '@core';
import { Subject } from 'rxjs';
import { Reloads } from './reloads';

describe('Reloads', () => {
  let answers: Subject<string>[];
  let quiets: boolean[];
  const next = vi.fn();
  const error = vi.fn();
  let reloads: Reloads<string>;

  const failure = (status: number): ApiError => ({ status, code: 'x', title: '' });
  const answer = (value: string) => {
    const latest = answers[answers.length - 1];
    latest.next(value);
    latest.complete();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    answers = [];
    quiets = [];
    next.mockReset();
    error.mockReset();
    reloads = new Reloads<string>(
      {
        request: (quiet) => {
          quiets.push(quiet);
          const response = new Subject<string>();
          answers.push(response);
          return response;
        },
        next,
        error,
      },
      TestBed.inject(DestroyRef),
    );
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('asks once for a burst, quietly', () => {
    for (let i = 0; i < 5; i++) {
      reloads.soon();
      vi.advanceTimersByTime(50);
    }
    expect(answers).toHaveLength(0);
    vi.advanceTimersByTime(50);
    expect(quiets).toEqual([true]);
    answer('a');
    expect(next).toHaveBeenCalledExactlyOnceWith('a');
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(1);
  });

  it('does not wait for a burst that never ends', () => {
    for (let ms = 0; ms < 3000; ms += 100) {
      reloads.soon();
      vi.advanceTimersByTime(100);
      if (answers.length && !next.mock.calls.length) answer('a');
    }
    expect(next).toHaveBeenCalled();
  });

  it('lets a slow answer come, and asks again after it for what changed meanwhile', () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    for (let i = 0; i < 10; i++) {
      reloads.soon();
      vi.advanceTimersByTime(300);
    }
    expect(answers).toHaveLength(1);
    answer('a');
    expect(next).toHaveBeenCalledExactlyOnceWith('a');
    expect(answers).toHaveLength(2);
    answer('b');
    expect(next).toHaveBeenLastCalledWith('b');
    expect(answers).toHaveLength(2);
  });

  it('asks at once for the person, in place of what was on its way', () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    reloads.soon();
    reloads.now();
    expect(quiets).toEqual([true, false]);
    answers[0].next('old');
    expect(next).not.toHaveBeenCalled();
    answer('new');
    expect(next).toHaveBeenCalledExactlyOnceWith('new');
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(2);
  });

  it('tries a quiet one again by itself, and says that it is behind meanwhile', () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    answers[0].error(failure(503));
    expect(error).not.toHaveBeenCalled();
    expect(reloads.behind()).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(answers).toHaveLength(2);
    answers[1].error(failure(0));
    vi.advanceTimersByTime(3999);
    expect(answers).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(quiets).toEqual([true, true, true]);
    answer('a');
    expect(reloads.behind()).toBe(false);
  });

  it('gives up on a quiet one that is never answered', () => {
    reloads.soon();
    vi.advanceTimersByTime(300 + 30_000);
    expect(reloads.behind()).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(answers).toHaveLength(2);
  });

  it('leaves a refusal, and any failure of what the person asked for, to the screen', () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    answers[0].error(failure(404));
    expect(error).toHaveBeenLastCalledWith(failure(404));
    reloads.now();
    answers[1].error(failure(503));
    expect(error).toHaveBeenLastCalledWith(failure(503));
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(2);
  });

  it('asks again for a change told while a load that then failed was running', () => {
    reloads.now();
    reloads.soon();
    vi.advanceTimersByTime(300);
    answers[0].error(failure(503));
    expect(error).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1999);
    expect(quiets).toEqual([false]);
    vi.advanceTimersByTime(1);
    expect(quiets).toEqual([false, true]);
    answer('a');
    expect(next).toHaveBeenCalledExactlyOnceWith('a');
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(2);
  });

  it('waits as long for a change told after a failed request of the person, who never waits', () => {
    reloads.now();
    answers[0].error(failure(503));
    reloads.soon();
    vi.advanceTimersByTime(1999);
    expect(quiets).toEqual([false]);
    vi.advanceTimersByTime(1);
    expect(quiets).toEqual([false, true]);
    answers[1].error(failure(503));
    reloads.now();
    expect(quiets).toEqual([false, true, false]);
  });

  it.each([
    ['a quiet request', () => vi.advanceTimersByTime(2000)],
    ['a request of the person', () => reloads.now()],
  ])('is not behind any more once %s is refused: nothing is tried again', (_, ask) => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    answers[0].error(failure(503));
    expect(reloads.behind()).toBe(true);
    ask();
    answers[1].error(failure(403));
    expect(error).toHaveBeenCalledExactlyOnceWith(failure(403));
    expect(reloads.behind()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(2);
  });

  /** Quiet requests fail until the wait for the next one is the longest. */
  const failForLong = () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    for (const wait of [2000, 4000, 8000, 16_000]) {
      answers[answers.length - 1].error(failure(503));
      vi.advanceTimersByTime(wait);
    }
    answers[answers.length - 1].error(failure(503));
    expect(answers).toHaveLength(5);
  };

  it('does not leave a told change to a long wait after failures', () => {
    failForLong();
    vi.advanceTimersByTime(3000);
    for (let i = 0; i < 3; i++) reloads.soon();
    vi.advanceTimersByTime(299);
    expect(answers).toHaveLength(5);
    vi.advanceTimersByTime(1);
    expect(answers).toHaveLength(6);
    answer('a');
    expect(reloads.behind()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(6);
  });

  it('does not wait longer when the clock is set back, however many changes are told', () => {
    failForLong();
    vi.setSystemTime(Date.now() - 3 * 60 * 60 * 1000);
    for (let ms = 0; ms < 2000; ms += 100) {
      reloads.soon();
      vi.advanceTimersByTime(100);
    }
    expect(answers).toHaveLength(6);
  });

  it('asks soon again for a change told right before or during a request that failed', () => {
    failForLong();
    vi.advanceTimersByTime(30_000);
    expect(answers).toHaveLength(6);
    reloads.soon();
    vi.advanceTimersByTime(300);
    answers[5].error(failure(503));
    vi.advanceTimersByTime(2000);
    expect(answers).toHaveLength(7);
    reloads.soon();
    answers[6].error(failure(503));
    vi.advanceTimersByTime(2000);
    expect(answers).toHaveLength(8);
  });

  it('does not hammer an API that fails, however many changes are told', () => {
    for (let ms = 0; ms < 20_000; ms += 100) {
      reloads.soon();
      vi.advanceTimersByTime(100);
      if (answers[answers.length - 1]?.observed) answers[answers.length - 1].error(failure(503));
    }
    expect(answers.length).toBeGreaterThan(7);
    expect(answers.length).toBeLessThanOrEqual(10);
  });

  it.each([
    ['a told change', () => reloads.soon()],
    [
      'a quiet request',
      () => {
        reloads.soon();
        vi.advanceTimersByTime(300);
      },
    ],
    ['a retry', () => failForLong()],
  ])('goes on by itself when the request of the person replaced %s and failed', (_, owe) => {
    owe();
    // Twice: what was owed is not forgotten with the first.
    reloads.now();
    reloads.now();
    const count = answers.length;
    answers[count - 1].error(failure(503));
    expect(error).toHaveBeenCalledExactlyOnceWith(failure(503));
    expect(reloads.behind()).toBe(true);
    expect(answers).toHaveLength(count);
    vi.advanceTimersByTime(30_000);
    expect(answers).toHaveLength(count + 1);
    expect(quiets[count]).toBe(true);
    answer('a');
    expect(reloads.behind()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(count + 1);
  });

  it('owes nothing more after an answer or a refusal', () => {
    reloads.soon();
    reloads.now();
    answer('a');
    reloads.now();
    answers[1].error(failure(503));
    reloads.soon();
    reloads.now();
    answers[2].error(failure(404));
    reloads.now();
    answers[3].error(failure(503));
    vi.advanceTimersByTime(60_000);
    expect(answers).toHaveLength(4);
  });

  it('gives up on a request of the person that is never answered, and goes on', () => {
    reloads.now();
    reloads.soon();
    vi.advanceTimersByTime(29_999);
    expect(error).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(error).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(quiets).toEqual([false, true]);
  });

  it('does nothing after the screen is gone', () => {
    TestBed.resetTestingModule();
    reloads.now();
    reloads.soon();
    expect(vi.getTimerCount()).toBe(0);
    expect(answers).toHaveLength(0);
  });

  it('ends with the screen', () => {
    reloads.soon();
    vi.advanceTimersByTime(300);
    reloads.soon();
    TestBed.resetTestingModule();
    expect(answers[0].observed).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
