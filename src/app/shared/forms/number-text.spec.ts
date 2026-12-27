import { readNumber } from './number-text';

describe('a typed number', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['0', 0],
    ['12.75', 12.75],
    ['2,5', 2.5],
    ['٢٫٥', 2.5],
    ['١٢٣٤', 1234],
    ['-1', -1],
    ['3.', 3],
    ['12x', 'invalid'],
    ['1.2.3', 'invalid'],
    // One thousand, or one?
    ['1,000', 'invalid'],
    ['١٬٠٠٠', 'invalid'],
  ])('"%s" is %s', (text, value) => {
    expect(readNumber(text)).toBe(value);
  });
});
