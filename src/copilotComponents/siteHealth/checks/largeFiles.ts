import type { ICheckResult, IEvidenceItem } from '../models/types';
import { THRESHOLDS, TOP_ITEMS } from './constants';
import { result, siteScope, type ICheck, type ICheckContext } from './types';

export function evaluateLargeFiles(count: number, items: IEvidenceItem[]): ICheckResult {
  const state = count === 0 ? 'pass' : count >= THRESHOLDS.largeFilesFail ? 'fail' : 'warning';
  const sorted: IEvidenceItem[] = [...items].sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
  const bytes: number = sorted.reduce((sum, i) => sum + (i.size ?? 0), 0);
  return result('largeFiles', state, { count, topBytes: bytes, minBytes: THRESHOLDS.largeFileBytes }, sorted.slice(0, TOP_ITEMS));
}

export const largeFilesCheck: ICheck = {
  id: 'largeFiles',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    const found = await ctx.graph.searchFiles(`${siteScope(ctx.site)} AND Size>=${THRESHOLDS.largeFileBytes}`, { size: TOP_ITEMS });
    return evaluateLargeFiles(found.total, found.items);
  }
};
