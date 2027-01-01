import { listText } from '../i18n/list-text';
import { listNames, named } from '../ui/sentence/sentence';
import { localName, localText } from '../pipes/local-name';
import { DefinitionField, Translate } from './definition-config';
import { DefinitionTypes, usageKindKey } from './definition-types';
import { DefinitionSummary } from './definition.models';

/** The names of linked definitions for the `[names]` of `app-sentence`, an inactive one marked. */
export function linkedNames(
  linked: readonly DefinitionSummary[],
  t: Translate,
  lang: string,
): string {
  return listNames(
    linked.map((d) => {
      const name = localName(lang, d.nameAr, d.nameEn);
      return d.isEffectivelyActive ? name : `${named(name)} (${t('status.inactive')})`;
    }),
    lang,
  );
}

/** What a kind of use is called: its own text, else its type and link by their names. */
export function usageLabel(kind: string, types: DefinitionTypes, t: Translate): string {
  const key = usageKindKey(kind);
  const translated = t(key);
  if (translated !== key) return translated;
  // A child type ("catalog.skill") or a link ("catalog.skill.prerequisites"): name the type, then the link.
  const parts = kind.split('.');
  const info = types.find(parts.slice(0, 2).join('.'));
  if (!info) return kind;
  const label = t(info.labelKey);
  if (parts.length < 3) return label;
  const link = parts.slice(2).join('.');
  const fieldKey = `${parts[0]}.fields.${link}`;
  const field = t(fieldKey);
  return `${label} · ${field === fieldKey ? link : field}`;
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
