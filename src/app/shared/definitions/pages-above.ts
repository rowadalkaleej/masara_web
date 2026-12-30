import { PageAbove } from '../ui/page-header/page-header';
import { DefinitionScreenConfig } from './definition-config';
import { DefinitionTypes } from './definition-types';

/** The first page of the module that keeps these definitions: above each of its lists. */
export const moduleAbove = (type: string): PageAbove => {
  const module = type.split('.')[0];
  return { labelKey: `${module}.title`, link: `/${module}` };
};

/** The pages above one of an entry: the module, and the list of its kind. */
export const listAbove = (config: DefinitionScreenConfig, types: DefinitionTypes): PageAbove[] => [
  moduleAbove(config.type),
  { labelKey: `${config.i18n}.title`, link: types.get(config.type).route },
];
