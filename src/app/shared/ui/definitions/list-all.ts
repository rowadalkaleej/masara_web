import { Observable } from 'rxjs';
import { allPages } from '../../data/all-pages';
import { DefinitionApi } from '../../definitions/definition.api';
import { DefinitionListItem, DefinitionListQuery } from '../../definitions/definition.models';

/** Every row of a list of definitions ({@link allPages}). */
export function listAll(
  api: DefinitionApi,
  query: Partial<DefinitionListQuery> = {},
): Observable<DefinitionListItem[]> {
  return allPages((page, pageSize) => api.list({ ...query, page, pageSize }));
}
