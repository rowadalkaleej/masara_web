import { LocalizedText } from '../data-access/catalog.api';
import { listText, unitText } from '../ui/age-text';
import { MasteryRule } from '../ui/objective-defaults';

type Translate = (key: string, params?: Record<string, unknown>) => string;

/**
 * The template as sentences, by heading. A sentence is the text `catalog.iepTemplates.sentences.<key>`, with the place
 * of each value as `{value}`. `name` stands for the code and both names; every other value is a field of the config.
 */
export const GROUPS: readonly {
  key: string;
  sentences: readonly { key: string; values: readonly string[] }[];
}[] = [
  {
    key: 'about',
    sentences: [
      { key: 'name', values: ['name'] },
      { key: 'ageRanges', values: ['ageRanges'] },
      { key: 'whenToUse', values: ['whenToUse'] },
    ],
  },
  {
    key: 'dates',
    sentences: [
      { key: 'length', values: ['length'] },
      { key: 'periods', values: ['noticeDays', 'graceDays'] },
    ],
  },
  {
    key: 'sections',
    sentences: ['behaviourPlan', 'transitionPlan', 'familyRole', 'consultation'].map((key) => ({
      key,
      values: [key],
    })),
  },
  {
    key: 'progress',
    sentences: [
      'masteryRule',
      'sessionsWithoutImprovement',
      'daysWithoutSession',
      'followUpCheckDays',
    ].map((key) => ({ key, values: [key] })),
  },
  { key: 'guardian', sentences: [{ key: 'guardianSees', values: ['guardianSees'] }] },
];

/** A piece of a sentence: words, or the place of a value. */
export interface Part {
  text: string;
  value?: string;
}

/** Cuts a translated sentence at its values. One the translation leaves out comes last, so it can still be changed. */
export function partsOf(sentence: string, values: readonly string[]): Part[] {
  const parts = sentence
    .split(/\{(\w+)\}/)
    .map((text, i): Part => (i % 2 ? { text: '', value: text } : { text }))
    .filter((part) => part.value || part.text);
  const left = values.filter((v) => !parts.some((part) => part.value === v));
  return [...parts, ...left.map((value) => ({ text: '', value }))];
}

/** The settings of a template in words, by field. Numbers come from inputs, so they may be missing. */
export function valueText(
  key: string,
  attributes: Record<string, unknown>,
  lang: string,
  t: Translate,
): string {
  const value = attributes[key];
  const choose = t('catalog.iepTemplates.choose');
  switch (key) {
    case 'length':
      if (value !== 'Months') {
        return value ? t(`catalog.values.templateLengths.${value}`) : choose;
      }
      return isNumber(attributes['lengthMonths'])
        ? unitText(attributes['lengthMonths'], 'month', lang)
        : choose;
    case 'noticeDays':
    case 'graceDays':
      return isNumber(value) ? unitText(value, 'day', lang) : choose;
    case 'daysWithoutSession':
    case 'followUpCheckDays':
      return isNumber(value) ? unitText(value, 'day', lang) : t('catalog.iepTemplates.off');
    case 'sessionsWithoutImprovement':
      return isNumber(value) ? sessionsText(value, lang, t) : t('catalog.iepTemplates.off');
    case 'masteryRule': {
      const rule = value as MasteryRule | null;
      return isNumber(rule?.sessions)
        ? t('catalog.iepTemplates.masteryValue', {
            count: sessionsText(rule.sessions, lang, t),
            order: t(`catalog.objectives.masteryRule.${rule.consecutive ? 'consecutive' : 'any'}`),
          })
        : choose;
    }
    case 'guardianSees': {
      const parts = (value ?? []) as string[];
      return parts.length
        ? listText(
            parts.map((part) => t(`catalog.values.guardianParts.${part}`)),
            lang,
          )
        : t('catalog.iepTemplates.guardianSeesNothing');
    }
    case 'whenToUse': {
      const { ar, en } = (value ?? {}) as LocalizedText;
      const [first, second] = lang === 'ar' ? [ar, en] : [en, ar];
      return first?.trim() || second?.trim() || t('catalog.iepTemplates.noNote');
    }
    default:
      return value ? t(`catalog.values.sectionStates.${value}`) : choose;
  }
}

function sessionsText(n: number, lang: string, t: Translate): string {
  return t(`catalog.iepTemplates.sessionCount.${new Intl.PluralRules(lang).select(n)}`, { n });
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}
