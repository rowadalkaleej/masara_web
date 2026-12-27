import { inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { localText } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { isolated } from '../ui/iep-ui';
import { resultWords } from '../ui/result-text';

/** Takes the last tap back, and says what the objective has now, for who does not see it. Call it in an injection context. */
export function undoer(): (record: RecordEditing) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const words = resultWords();
  return (record) => {
    const objective = record.undo();
    if (!objective) return '';
    return transloco.translate('iep.record.said.undone', {
      objective: isolated(localText(language.code(), objective.performance)),
      result: words(record.record().results[objective.objectiveId], objective),
    });
  };
}
