import { TagTone } from '@shared';
import { ReportStatus } from '../data-access/report-models';

/** The label of each state of a progress report. A Draft waits for a Supervisor. */
export const REPORT_TONES: Record<ReportStatus, TagTone> = {
  Draft: 'gold',
  Published: 'success',
  Discarded: 'neutral',
};
