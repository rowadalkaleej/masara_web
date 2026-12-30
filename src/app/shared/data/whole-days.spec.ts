import { wholeDays } from './whole-days';

describe('wholeDays', () => {
  it('runs from the start of the first day to the end of the last, where the user is', () => {
    expect(wholeDays('2026-04-05', '2026-04-09')).toEqual({
      from: new Date(2026, 3, 5).toISOString(),
      to: new Date(2026, 3, 10).toISOString(),
    });
  });

  it('leaves a side open that has no day', () => {
    expect(wholeDays(null, undefined)).toEqual({ from: null, to: null });
  });
});
