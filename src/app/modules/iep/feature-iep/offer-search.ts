import { IepEntry, OfferedObjective } from '../data-access/models';

type Words = readonly (string | null | undefined)[];

const names = (entry: IepEntry | null) => [entry?.nameAr, entry?.nameEn];

/** The texts of an objective that are searched, in both languages. */
export const objectiveWords = (o: OfferedObjective): Words => [
  ...[o.performance, o.condition, o.criterion].flatMap((t) => [t.ar, t.en]),
  o.code,
  ...names(o.domain),
  ...names(o.subject),
  ...o.sourceDiagnoses.flatMap(names),
];

/** The texts of any other entry that are searched. */
export const entryWords = (entry: IepEntry): Words => [...names(entry), entry.code];
