import { personName } from './person-name';

it('picks the English name only in English and only when there is one', () => {
  expect(personName('en', 'سالم', 'Salem')).toBe('Salem');
  expect(personName('en', 'سالم', null)).toBe('سالم');
  expect(personName('ar', 'سالم', 'Salem')).toBe('سالم');
});
