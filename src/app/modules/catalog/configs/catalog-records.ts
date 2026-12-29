import { DefinitionRecord } from '@shared';
import { itemsToName, itemsInWords } from './checklist-changes';

/** An entry's place in the standard set. The row says what was done, so no column adds to it. */
export const STANDARD_SET_ENTRY: DefinitionRecord = {
  entity: 'StandardSetEntry',
  hidden: ['DefinitionId', 'AddedAt', 'AddedBy'],
};

const TEMPLATE_LABEL = 'audit.fields.TemplateId';

/** The template an Age range is set to start new IEPs with. */
export const DEFAULT_TEMPLATE: DefinitionRecord = {
  entity: 'DefaultTemplate',
  hidden: ['AgeRangeId', 'MarkedAt', 'MarkedBy'],
  columns: {
    TemplateId: {
      names: {
        type: 'catalog.iep_template',
        ids: (from, to) => [from, to].filter((id) => typeof id === 'string'),
      },
      describe: (from, to, { t, nameOf }) => {
        const name = (id: unknown) => (typeof id === 'string' ? nameOf(id) : '—');
        return [{ label: t(TEMPLATE_LABEL), from: name(from), to: name(to) }];
      },
    },
  },
};

/** Who asks a version of a session form, in the words of the dialog that publishes it. */
const reaches = (value: unknown) =>
  `catalog.sessionForms.publish.${value ? 'alsoRunning' : 'newOnly'}.label`;

/** The published versions of a session form. A new one is a publish, and a change is that it was applied. */
export const SESSION_FORM_VERSION: DefinitionRecord = {
  entity: 'SessionFormVersion',
  hidden: ['SessionFormId', 'PublishedAt', 'PublishedBy', 'AppliedAt', 'AppliedBy'],
  columns: {
    Number: {
      // A deleted version only has the number it had.
      describe: (from, to, { t }) => [
        { label: t('catalog.checklists.versionLabel'), from: null, to: String(to ?? from) },
      ],
    },
    ReachesRunningIeps: {
      describe: (from, to, { t }) =>
        typeof to === 'boolean'
          ? [
              {
                label: t('catalog.sessionForms.changes.reaches'),
                from: typeof from === 'boolean' ? t(reaches(from)) : null,
                to: t(reaches(to)),
              },
            ]
          : [],
    },
  },
};

/** The items of a checklist, kept by version. A frozen version also holds a copy of its wording, which is no change. */
export const CHECKLIST_VERSION: DefinitionRecord = {
  entity: 'ChecklistVersion',
  hidden: ['ChecklistId', 'Content', 'CreatedAt', 'CreatedBy', 'Version'],
  columns: {
    Number: {
      // A deleted version only has the number it had.
      describe: (from, to, { t }) => [
        { label: t('catalog.checklists.versionLabel'), from: null, to: String(to ?? from) },
      ],
    },
    Items: {
      names: { type: 'catalog.skill_item', ids: itemsToName },
      describe: itemsInWords,
    },
    UsedAt: {
      describe: (_, to, { t, date }) =>
        typeof to === 'string'
          ? [{ label: t('catalog.checklists.changes.usedAt'), from: null, to: date(to) }]
          : [],
    },
  },
};
