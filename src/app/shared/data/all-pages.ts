import { EMPTY, Observable, defer, expand, reduce } from 'rxjs';

/** The most rows that the API gives in one page. */
const PAGE_SIZE = 100;

/** Every row of a list, page after page. For lists that are short by nature, such as the children of one entry or the groups of a branch in a year. */
export function allPages<T>(
  read: (page: number, pageSize: number) => Observable<{ items: T[]; totalCount: number }>,
): Observable<T[]> {
  return defer(() => {
    let count = 0;
    return read(1, PAGE_SIZE).pipe(
      expand(({ items, totalCount }, index) => {
        count += items.length;
        return items.length && count < totalCount ? read(index + 2, PAGE_SIZE) : EMPTY;
      }),
      reduce((all, { items }) => [...all, ...items], [] as T[]),
    );
  });
}
