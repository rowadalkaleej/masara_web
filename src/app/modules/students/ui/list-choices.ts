import { Signal, computed, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { Loaded, LoadedView, localName, translationChanges } from '@shared';
import { NamedItem } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';

/** An entry of a list, such as the nationalities. One that is no longer active is there for the person who has it. */
export type ListChoice = Omit<NamedItem, 'code'> & { isInactive?: true };

interface ListField {
  /** The active entries. */
  list: Loaded<NamedItem[]>;
  /** What is recorded of the person in this field. */
  recorded: () => string | null | undefined;
}

/**
 * What each field offers: the active entries of its list, and the one that is recorded in it, also when it is no longer active. So a person
 * keeps it when something else is saved, and nobody can choose another inactive one. Call it in an injection context.
 */
export function listChoices<F extends string>(
  fields: Readonly<Record<F, ListField>>,
): Record<F, LoadedView<readonly ListChoice[]>> {
  const api = inject(StudentsApi);
  const all = Object.entries<ListField>(fields);
  /** The ids that are recorded but not in their list, once every list was read, as one text: the same ones again ask for nothing new. */
  const inactiveIds = computed(() => {
    if (all.some(([, { list }]) => list.loading())) return '';
    const ids = all.map(([, { list, recorded }]) => {
      const id = recorded();
      return id && list.value()?.every((n) => n.id !== id) ? id : '';
    });
    return [...new Set(ids)].filter(Boolean).join();
  });
  const inactive = Loaded.following(() =>
    inactiveIds() ? api.listNames(inactiveIds().split(',')) : null,
  );
  /** The recorded entry comes when its name was read, or could not be. */
  const choices = ({ list, recorded }: ListField) =>
    list.map((active): readonly ListChoice[] => {
      const id = recorded();
      const isAnswered = !!inactive.value() || inactive.failed();
      if (!id || active.some((n) => n.id === id) || !isAnswered) return active;
      const named = inactive.value()?.find((n) => n.id === id);
      return [...active, { nameAr: '', nameEn: '', ...named, id, isInactive: true }];
    });
  return Object.fromEntries(all.map(([name, field]) => [name, choices(field)])) as Record<
    F,
    LoadedView<readonly ListChoice[]>
  >;
}

/** Writes an entry, with "(inactive)" after one that is no longer active. Call it in an injection context. */
export function choiceName(): Signal<(choice: ListChoice) => string> {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const translations = translationChanges();
  return computed(() => {
    translations();
    const code = language.code();
    return ({ nameAr, nameEn, isInactive }) => {
      const name = localName(code, nameAr, nameEn);
      return isInactive
        ? transloco.translate<string>('students.fields.inactiveEntry', {
            name: name || transloco.translate<string>('audit.nameUnavailable'),
          })
        : name;
    };
  });
}
