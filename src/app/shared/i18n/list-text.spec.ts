import { listText } from './list-text';

describe('listText', () => {
  it('joins texts as each language does', () => {
    expect(listText(['A', 'B', 'C'], 'en')).toBe('A, B, and C');
    expect(listText(['أ', 'ب', 'ج'], 'ar')).toBe('أ وب وج');
    expect(listText(['A'], 'ar')).toBe('A');
    expect(listText([], 'en')).toBe('');
  });
});
