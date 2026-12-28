import { Translate, listText, localText, unitText } from '@shared';
import { LocalizedText } from '../data-access/catalog.api';
import { MasteryRule, masteryRuleText, sessionsText } from './objective-defaults';

/** The sections that a template can show or require, in the order they are read. */
const SECTIONS = ['familyRole', 'behaviourPlan', 'transitionPlan', 'consultation'] as const;

/** The settings of a template by heading. Each is a field of the config. The names stand before the first ones. */
export const SETTING_GROUPS: readonly { key: string; settings: readonly string[] }[] = [
  { key: 'about', settings: ['whenToUse', 'ageRanges'] },
  { key: 'dates', settings: ['length', 'lengthMonths', 'noticeDays', 'graceDays'] },
  { key: 'guardian', settings: ['guardianSees'] },
  {
    key: 'progress',
    settings: [
      'masteryRule',
      'followUpCheckDays',
      'sessionsWithoutImprovement',
      'daysWithoutSession',
    ],
  },
  { key: 'sections', settings: SECTIONS },
];

/** A setting of a template in words. The length in months says their number itself. */
export function settingText(
  key: string,
  attributes: Record<string, unknown>,
  lang: string,
  t: Translate,
): string {
  const value = attributes[key];
  const off = () => t('catalog.iepTemplates.off');
  switch (key) {
    case 'length':
      if (value === 'Months' && isNumber(attributes['lengthMonths'])) {
        return unitText(attributes['lengthMonths'], 'month', lang);
      }
      return value ? t(`catalog.values.templateLengths.${value}`) : '—';
    case 'noticeDays':
    case 'graceDays':
      return isNumber(value) ? unitText(value, 'day', lang) : '—';
    case 'daysWithoutSession':
    case 'followUpCheckDays':
      return isNumber(value) ? unitText(value, 'day', lang) : off();
    case 'sessionsWithoutImprovement':
      return isNumber(value) ? sessionsText(value, t, lang) : off();
    case 'masteryRule':
      return value ? masteryRuleText(value as MasteryRule, t, lang) : '—';
    case 'guardianSees': {
      const parts = ((value ?? []) as string[]).map((part) =>
        t(`catalog.values.guardianParts.${part}`),
      );
      return parts.length ? listText(parts, lang) : t('catalog.iepTemplates.guardianSeesNothing');
    }
    case 'whenToUse':
      return localText(lang, value as LocalizedText | null) || t('catalog.iepTemplates.noNote');
    default:
      return value ? t(`catalog.values.sectionStates.${value}`) : '—';
  }
}

/** The names of the sections that a template shows or requires. */
export function sectionsText(
  attributes: Record<string, unknown>,
  lang: string,
  t: Translate,
): string {
  const shown = SECTIONS.filter((key) => (attributes[key] ?? 'Hidden') !== 'Hidden').map((key) =>
    t(`catalog.fields.${key}`),
  );
  return shown.length ? listText(shown, lang) : t('catalog.iepTemplates.noSections');
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}
