import { Translate, listText, unitText } from '@shared';
import { IEP_STATUSES, IepSettingsValues, MasteryRule } from '../data-access/models';

/** A setting as the API names it in `changedByHand`. The length and its months are one, and so is the mastery rule. */
export type SettingKey = Exclude<keyof IepSettingsValues, 'lengthMonths'>;

/** The settings by heading, as they are read on a template and on an IEP. */
export const SETTING_GROUPS: readonly { key: string; settings: readonly SettingKey[] }[] = [
  { key: 'dates', settings: ['length', 'noticeDays', 'graceDays'] },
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
  { key: 'sections', settings: ['familyRole', 'behaviourPlan', 'transitionPlan', 'consultation'] },
];

/** A text with a number `n` in it, in the plural form of the language. `textKey` has a text for each form. */
export function countText(textKey: string, n: number, lang: string, t: Translate): string {
  return t(`${textKey}.${new Intl.PluralRules(lang).select(n)}`, { n });
}

/** A number of sessions in words. */
export const sessionsText = (n: number, lang: string, t: Translate): string =>
  countText('iep.sessionCount', n, lang, t);

/** "3 sessions in a row". */
export function masteryRuleText(rule: MasteryRule, lang: string, t: Translate): string {
  return t('iep.masteryRule', {
    sessions: sessionsText(rule.sessions, lang, t),
    order: t(`iep.order.${rule.consecutive}`),
  });
}

/** The value of a setting in words. */
export function settingText(
  key: SettingKey,
  settings: IepSettingsValues,
  lang: string,
  t: Translate,
): string {
  switch (key) {
    case 'length':
      return settings.length === 'Months'
        ? fieldText('lengthMonths', settings.lengthMonths, lang, t)
        : fieldText('length', settings.length, lang, t);
    case 'masteryRule':
      return masteryRuleText(settings.masteryRule, lang, t);
    case 'guardianSees':
      return fieldText(key, settings.guardianSees.join(','), lang, t);
    default:
      return fieldText(key, settings[key], lang, t);
  }
}

/**
 * One value of a setting in words, by the name it has in the history. There every value is a text, a list with commas, and
 * the length and the mastery rule have a field for each of their parts. Those of the other parts of an IEP are here too.
 */
export function fieldText(
  field: string,
  value: string | number | null,
  lang: string,
  t: Translate,
): string {
  switch (field) {
    case 'length':
      return value === null ? '—' : t(`iep.lengths.${value}`);
    case 'lengthMonths':
      return value === null ? '—' : unitText(Number(value), 'month', lang);
    case 'noticeDays':
    case 'graceDays':
    case 'daysWithoutSession':
    case 'followUpCheckDays':
      return value === null ? t('iep.off') : unitText(Number(value), 'day', lang);
    case 'sessionsWithoutImprovement':
      return value === null ? t('iep.off') : sessionsText(Number(value), lang, t);
    case 'masteryRule.sessions':
      return value === null ? '—' : sessionsText(Number(value), lang, t);
    case 'masteryRule.consecutive':
      return value === null ? '—' : t(`iep.order.${value}`);
    case 'behaviourPlan':
    case 'transitionPlan':
    case 'familyRole':
    case 'consultation':
      return value === null ? '—' : t(`iep.sectionStates.${value}`);
    case 'measurementType':
      return value === null ? '—' : t(`iep.measurementTypes.${value}`);
    case 'direction':
      return value === null ? '—' : t(`iep.directions.${value}`);
    case 'status':
      if (value === null) return '—';
      // Of the IEP itself, or of an objective.
      return IEP_STATUSES.some((s) => s === value)
        ? t(`iep.statuses.${value}`)
        : t(`iep.objectives.statuses.${value}`);
    case 'how':
      return value === null ? '—' : t(`iep.ended.how.${value}`);
    case 'reasonCode':
      return value === null ? '—' : t(`iep.rejectCodes.${value}`);
    case 'decision':
      return value === null ? '—' : t(`iep.reviews.decisions.${value}`);
    case 'reviewFlag':
      return value === null ? '—' : t(`iep.review.kinds.${value}`);
    case 'ownText':
      return value === null ? '—' : t(`iep.ownText.states.${value}`);
    case 'mode':
      return value === null ? '—' : t(`iep.services.modes.${value}`);
    case 'placement':
      return value === null ? '—' : t(`iep.placement.kinds.${value}`);
    case 'section':
      return value === null ? '—' : t(`iep.sections.names.${value}`);
    case 'likelyReason':
      return value === null ? '—' : t(`iep.behaviour.reasons.${value}`);
    case 'transitionType':
      return value === null ? '—' : t(`iep.transition.types.${value}`);
    case 'done':
      return value === null ? '—' : t(`iep.transition.isDone.${value}`);
    case 'notHeldReason':
      return value === null ? '—' : t(`iep.sessions.notHeld.${value}`);
    case 'substitute':
      return value === null ? t('iep.sessions.noSubstitute') : String(value);
    case 'fileKind':
      return value === null ? '—' : t(`iep.record.files.kinds.${value}`);
    case 'fileShown':
    case 'sessionShown':
    case 'cancelledShown':
      return value === null ? '—' : t(`iep.guardianView.isCancelledShown.${value}`);
    case 'subjects':
      return value === null ? t('iep.accommodations.allSubjects') : String(value);
    case 'sessionMinutes':
      return value === null ? '—' : unitText(Number(value), 'minute', lang);
    case 'startDate':
    case 'endDate':
      return value === null ? t('iep.services.ofTheIep') : String(value);
    case 'totalByHand':
      return value === null ? t('iep.services.calculated') : String(value);
    case 'extraSessions':
      return String(value ?? 0);
    case 'plannedDate':
      return value === null ? t('iep.sessions.noDay') : String(value);
    case 'guardianSees':
    case 'guardianView':
      return value
        ? listText(
            String(value)
              .split(',')
              .map((part) => t(`iep.guardianParts.${part}`)),
            lang,
          )
        : t('iep.guardianSeesNothing');
    default:
      return value === null || value === '' ? '—' : String(value);
  }
}
