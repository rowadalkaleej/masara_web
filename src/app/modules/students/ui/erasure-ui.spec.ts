import { FormControl } from '@angular/forms';
import { isAdult, oneOf } from './erasure-ui';

describe('an adult', () => {
  // The API counts the birthday of 29 February on the 28th in a year without it.
  it.each([
    { born: '2008-03-10', today: '2026-03-09', adult: false },
    { born: '2008-03-10', today: '2026-03-10', adult: true },
    { born: '2008-02-29', today: '2026-02-27', adult: false },
    { born: '2008-02-29', today: '2026-02-28', adult: true },
  ])('$born is one on $today: $adult', ({ born, today, adult }) => {
    expect(isAdult(born, today)).toBe(adult);
  });
});

describe('a name typed in', () => {
  const isRight = (typed: string) => !oneOf('سالم خالد', 'Salem Khaled')(new FormControl(typed));

  it('is that of the student in either language, also copied from the page', () => {
    expect(isRight('سالم خالد')).toBe(true);
    expect(isRight(' salem  khaled ')).toBe(true);
    // The page keeps the direction of a name with marks that nobody sees.
    expect(isRight('\u2068Salem Khaled\u2069')).toBe(true);
    expect(isRight('Sara Khaled')).toBe(false);
  });
});
