import { inlineApiErrorKey } from '@shared';

/** Translation key of an API error, or null when the global handler already shows it. Diagnosis codes all have
 * their own text in the module scope: `diagnosis.categories.too_deep` → `diagnosis.errors.categories_too_deep`. */
export function diagnosisErrorKey(error: { status: number; code: string }): string | null {
  if (!error.code?.startsWith('diagnosis.')) return inlineApiErrorKey(error);
  return `diagnosis.errors.${error.code.slice('diagnosis.'.length).replaceAll('.', '_')}`;
}

/** Pre-built `MatDialog` sizes. */
export const DIALOG = { width: '34rem', maxWidth: 'calc(100vw - 32px)' };

/** Plain tables of the module (navy header, zebra rows, like the shared DataTable) and small layout helpers. */
export const DX_STYLES = `
  .dx-wrap { overflow-x: auto; }
  table.dx { inline-size: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
  table.dx th {
    background: var(--color-primary); color: #fff; font-size: 13px; font-weight: 500;
    text-align: start; padding: 10px 12px; white-space: nowrap;
  }
  table.dx td { padding: 6px 12px; border-block-end: 1px solid #e1e6ec; vertical-align: middle; }
  table.dx tbody tr:nth-child(even) { background: var(--color-surface-muted); }
  table.dx .num { text-align: end; }
  table.dx .actions { text-align: end; white-space: nowrap; }
  .mono { font-family: ui-monospace, monospace; font-size: 13px; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .spacer { flex: 1 1 auto; }
`;
