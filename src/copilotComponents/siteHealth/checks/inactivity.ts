import type { ICheckResult, IEvidenceItem } from '../models/types';
import { daysSince } from '../services/format';
import { THRESHOLDS } from './constants';
import { result, siteScope, type ICheck, type ICheckContext } from './types';

/** Days since the newest file change; falls back to the site's own last change. */
export function evaluateInactivity(newestFile: IEvidenceItem | undefined, siteModified: string | undefined, now: Date): ICheckResult {
  const fileDays: number | undefined = daysSince(newestFile?.modified, now);
  const days: number | undefined = fileDays ?? daysSince(siteModified, now);
  if (days === undefined) {
    return result('inactivity', 'notApplicable');
  }
  const state = days >= THRESHOLDS.inactiveFailDays ? 'fail' : days >= THRESHOLDS.inactiveWarnDays ? 'warning' : 'pass';
  return result(
    'inactivity',
    state,
    { days, failDays: THRESHOLDS.inactiveFailDays, noFiles: newestFile ? 0 : 1 },
    newestFile ? [newestFile] : []
  );
}

export const inactivityCheck: ICheck = {
  id: 'inactivity',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    const newest = await ctx.graph.searchFiles(siteScope(ctx.site), {
      size: 1,
      sort: { name: 'LastModifiedTime', isDescending: true }
    });
    return evaluateInactivity(newest.items[0], ctx.site.lastModified, ctx.now);
  }
};
