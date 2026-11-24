import { Injectable, inject } from '@angular/core';
import { DEFINITION_TYPES, DefinitionTypeInfo } from '@core';

export type { DefinitionTypeInfo } from '@core';

@Injectable({ providedIn: 'root' })
export class DefinitionTypes {
  private readonly all = new Map(
    (inject(DEFINITION_TYPES, { optional: true }) ?? []).flat().map((t) => [t.type, t] as const),
  );

  get(type: string): DefinitionTypeInfo {
    const info = this.all.get(type);
    if (!info) {
      throw new Error(`Unknown definition type '${type}'. Register it in DEFINITION_TYPES.`);
    }
    return info;
  }

  find(type: string): DefinitionTypeInfo | undefined {
    return this.all.get(type);
  }
}

/** The translation key of a usage row's kind: a type (`catalog.skill`), a link set or a table. */
export function usageKindKey(kind: string): string {
  return `definitions.usage.${kind.replace(/\./g, '_')}`;
}
