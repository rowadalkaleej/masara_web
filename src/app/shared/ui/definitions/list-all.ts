import { EMPTY, Observable, defer, expand, reduce } from 'rxjs';
import { DefinitionApi } from '../../definitions/definition.api';
import { DefinitionListItem, DefinitionListQuery } from '../../definitions/definition.models';

const PAGE_SIZE = 100;

/** Every row of a list, page after page. For lists that are short by nature, such as the children of one entry. */
export function listAll(
  api: DefinitionApi,
  query: Partial<DefinitionListQuery> = {},
): Observable<DefinitionListItem[]> {
  const read = (page: number) => api.list({ ...query, page, pageSize: PAGE_SIZE });
  return defer(() => {
    let count = 0;
    return read(1).pipe(
      expand(({ items, totalCount }, index) => {
        count += items.length;
        return items.length && count < totalCount ? read(index + 2) : EMPTY;
      }),
      reduce((all, { items }) => [...all, ...items], [] as DefinitionListItem[]),
    );
  });
}
