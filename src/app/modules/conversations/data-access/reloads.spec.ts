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
    expect(quiets).toEqual([false, true]);
    answer('a');
    expect(next).toHaveBeenCalledExactlyOnceWith('a');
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
