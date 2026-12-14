import type { ICheckResult, IEvidenceItem } from '../models/types';
import { monthsBefore } from '../services/format';
import { THRESHOLDS, TOP_ITEMS } from './constants';
import { result, siteScope, type ICheck, type ICheckContext } from './types';

export function evaluateStaleContent(stale: number, total: number, items: IEvidenceItem[]): ICheckResult {
  if (total <= 0) {
    return result('staleContent', 'pass', { count: 0, total: 0, percent: 0, months: THRESHOLDS.staleMonths });
  }
  const count: number = Math.min(stale, total);
  const percent: number = Math.round((count / total) * 100);
  const state = percent >= THRESHOLDS.staleFailPercent ? 'fail' : percent >= THRESHOLDS.staleWarnPercent ? 'warning' : 'pass';
  return result('staleContent', state, { count, total, percent, months: THRESHOLDS.staleMonths }, items.slice(0, TOP_ITEMS));
}

export const staleContentCheck: ICheck = {
  id: 'staleContent',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    const scope: string = siteScope(ctx.site);
    const before: string = monthsBefore(ctx.now, THRESHOLDS.staleMonths);
    const [all, stale] = await Promise.all([
      ctx.graph.searchFiles(scope, { size: 1 }),
      ctx.graph.searchFiles(`${scope} AND LastModifiedTime<${before}`, {
        size: TOP_ITEMS,
        sort: { name: 'LastModifiedTime', isDescending: false }
      })
    ]);
    return evaluateStaleContent(stale.total, all.total, stale.items);
  }
};
