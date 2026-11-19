import { toApiSort, toPageQuery } from './data-table';

describe('toPageQuery', () => {
  it('converts the 0-based page index to the API 1-based page', () => {
    expect(toPageQuery({ pageIndex: 2, pageSize: 20 })).toEqual({
      page: 3,
      pageSize: 20,
      sort: undefined,
    });
  });

  it('keeps the current sort', () => {
    expect(toPageQuery({ pageIndex: 0, pageSize: 10, sort: '-createdAt' }).sort).toBe('-createdAt');
  });
});

describe('toApiSort', () => {
  it('uses the API sort syntax, with a minus for descending', () => {
    expect(toApiSort({ active: 'createdAt', direction: 'desc' })).toBe('-createdAt');
    expect(toApiSort({ active: 'fullName', direction: 'asc' })).toBe('fullName');
  });

  it('clears the sort when the direction is cleared', () => {
    expect(toApiSort({ active: 'fullName', direction: '' })).toBeUndefined();
  });
});
