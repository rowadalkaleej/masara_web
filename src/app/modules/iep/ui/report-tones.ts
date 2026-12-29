import { TagTone } from '@shared';
import { ReportStatus } from '../data-access/report-models';

/** The label of each state of a progress report. */
export const REPORT_TONES: Record<ReportStatus, TagTone> = {
  Draft: 'neutral',
  Published: 'success',
  Discarded: 'neutral',
  Replaced: 'neutral',
  Withdrawn: 'problem',
};
