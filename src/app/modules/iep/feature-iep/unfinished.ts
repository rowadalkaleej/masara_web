import { objectiveFragment } from '@core';
import { IepUnfinished, WAITING_KINDS } from '../data-access/ending-models';
import { Iep, IepEntry } from '../data-access/models';
import { IepSuggestion } from '../data-access/service-models';
import { goalsOf } from '../ui/free-points';
import { Place } from './place-list';
import { sectionTitleId } from './section-card';
import { suggestionTitleId } from './suggestion';

export const waitsForSupervisor = ({ kind }: IepUnfinished): boolean =>
  WAITING_KINDS.some((k) => k === kind);

/** It waits on the page of a session. */
export const isOfSession = ({ kind }: IepUnfinished): boolean =>
  kind === 'SessionChange' || kind === 'SessionFileRemoval';

/**
 * What waits for a Supervisor, as far as the IEP says it: what waits in its sessions is not in it. The API lists all only from the notice
 * period on, and an IEP can be completed before.
 */
export function waitingOf(iep: Iep): IepUnfinished[] {
  const suggested = (
    kind: 'SupportServiceSuggestion' | 'AccommodationSuggestion',
    list: { suggestion: IepSuggestion | null; entry: IepEntry }[],
  ) =>
    list.flatMap(({ suggestion, entry }): IepUnfinished[] =>
      suggestion?.status === 'Waiting'
        ? [
            {
              kind,
              id: suggestion.id,
              name: { ar: entry.nameAr, en: entry.nameEn },
              section: null,
            },
          ]
        : [],
    );
  return [
    ...goalsOf(iep)
      .flatMap((goal) => goal.objectives)
      .filter((o) => o.ownText?.state === 'Waiting')
      .map((o): IepUnfinished => ({
        kind: 'PendingObjective',
        id: o.id,
        name: o.performance,
        section: null,
      })),
    ...suggested(
      'SupportServiceSuggestion',
      iep.services.suggestedSupportServices.map((s) => ({
        suggestion: s.suggestion,
        entry: s.service,
      })),
    ),
    ...suggested(
      'AccommodationSuggestion',
      iep.accommodations.suggested.map((a) => ({
        suggestion: a.suggestion,
        entry: a.accommodation,
      })),
    ),
  ];
}

/** Where it is finished, on the page of the IEP or on that of a session, and the sentence that leads there. */
export function placeOfUnfinished(unfinished: IepUnfinished): Place {
  const { kind, id, name, section } = unfinished;
  switch (kind) {
    case 'SessionChange':
    case 'SessionFileRemoval':
    case 'DraftSession':
    case 'IncompleteSession': {
      const { sessionId, sessionNumber: number } = unfinished;
      const route = ['/iep/sessions', sessionId];
      return { id: null, route, textKey: `iep.ending.unfinished.${kind}`, name, number };
    }
    case 'EmptySection':
      return { id: sectionTitleId(section), textKey: `iep.activation.missing.${section}` };
    case 'PendingObjective':
    case 'ObjectiveWithoutResponsible':
      return { id: objectiveFragment(id), textKey: `iep.ending.unfinished.${kind}`, name };
    default:
      return { id: suggestionTitleId(id), textKey: `iep.ending.unfinished.${kind}`, name };
  }
}
