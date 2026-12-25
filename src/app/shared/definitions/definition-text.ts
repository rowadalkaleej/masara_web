import { listText } from '../i18n/list-text';
import { localName, localText } from '../pipes/local-name';
import { DefinitionField, Translate } from './definition-config';
import { DefinitionSummary } from './definition.models';

/** The names of linked definitions as text, an inactive one marked. */
export function linkedNames(
  linked: readonly DefinitionSummary[],
  t: Translate,
  lang: string,
): string {
  return listText(
    linked.map((d) => {
      const name = localName(lang, d.nameAr, d.nameEn);
      return d.isEffectivelyActive ? name : `${name} (${t('status.inactive')})`;
    }),
    lang,
  );
}

/** An attribute value as text in lists, on the details page and in the history. */
export function formatAttribute(
  field: DefinitionField,
  value: unknown,
  t: Translate,
  lang: string,
): string {
  switch (field.kind) {
    case 'enum':
      return t(`${field.optionsKey}.${value}`);
    case 'enumSet':
      return listText(
        (value as string[]).map((v) => t(`${field.optionsKey}.${v}`)),
        lang,
      );
    case 'boolean':
      return t(value ? 'definitions.yes' : 'definitions.no');
    case 'duration': {
      const d = value as { value: number; unit: string };
      return `${d.value} ${t('definitions.units.' + d.unit)}`;
    }
    case 'localizedText':
      return localText(lang, value as { ar?: string; en?: string }) || '—';
    case 'number':
    case 'text':
      return String(value);
    case 'custom':
      return field.format?.(value, t, lang) ?? '—';
    default:
      return '—';
  }
}
