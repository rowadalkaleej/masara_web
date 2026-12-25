import { TestBed } from '@angular/core/testing';
import { UserActivity } from './user-activity';

const KEY = 'masara.lastActivity';

describe('UserActivity', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it.each(['keydown', 'pointerdown', 'wheel', 'touchstart', 'touchmove', 'input'])(
    'counts %s, also when the page keeps the event to itself',
    (name) => {
      const activity = TestBed.inject(UserActivity);
      expect(activity.lastAt()).toBeNull();
      const field = document.body.appendChild(document.createElement('input'));
      field.addEventListener(name, (e) => e.stopPropagation());
      field.dispatchEvent(new Event(name, { bubbles: true }));
      field.remove();
      expect(activity.lastAt()).toBe(Date.now());
    },
  );

  it('does not count a scroll, which the app makes itself', () => {
    const activity = TestBed.inject(UserActivity);
    document.dispatchEvent(new Event('scroll'));
    expect(activity.lastAt()).toBeNull();
  });

  it('knows what was done in another tab, and before a reload', () => {
    const activity = TestBed.inject(UserActivity);
    const told = vi.fn();
    activity.changes.subscribe(told);
    localStorage.setItem(KEY, String(Date.now() - 5_000));
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(told).toHaveBeenCalledOnce();
    expect(activity.lastAt()).toBe(Date.now() - 5_000);
  });

  it('takes nothing for later than now, and nothing for a time that is none', () => {
    const activity = TestBed.inject(UserActivity);
    localStorage.setItem(KEY, String(Date.now() + 3_600_000));
    expect(activity.lastAt()).toBe(Date.now());
    localStorage.setItem(KEY, 'x');
    expect(activity.lastAt()).toBeNull();
  });

  it('tells the other tabs once a second at most', () => {
    const activity = TestBed.inject(UserActivity);
    activity.mark();
    const first = localStorage.getItem(KEY);
    vi.advanceTimersByTime(500);
    activity.mark();
    expect(localStorage.getItem(KEY)).toBe(first);
    expect(activity.lastAt()).toBe(Date.now());
    vi.advanceTimersByTime(500);
    activity.mark();
    expect(localStorage.getItem(KEY)).toBe(String(Date.now()));
  });
});
