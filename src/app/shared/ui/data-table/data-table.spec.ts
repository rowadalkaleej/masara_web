import { toPageQuery } from './data-table';

describe('toPageQuery', () => {
  it('converts PrimeNG offsets to 1-based pages', () => {
    expect(toPageQuery({ first: 40, rows: 20 }, 20)).toEqual({
      page: 3,
      pageSize: 20,
      sort: undefined,
    });
  });

  it('uses the API sort syntax, with a minus for descending', () => {
    expect(
      toPageQuery({ first: 0, rows: 10, sortField: 'createdAt', sortOrder: -1 }, 20).sort,
    ).toBe('-createdAt');
    expect(toPageQuery({ first: 0, rows: 10, sortField: 'fullName', sortOrder: 1 }, 20).sort).toBe(
      'fullName',
    );
  });

  it('falls back to the default page size', () => {
    expect(toPageQuery({}, 50)).toEqual({ page: 1, pageSize: 50, sort: undefined });
  });
});
