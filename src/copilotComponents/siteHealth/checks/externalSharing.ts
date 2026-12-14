import type { ICheckResult, IEvidenceItem } from '../models/types';
import { GraphError } from '../services/GraphService';
import { THRESHOLDS, TOP_ITEMS } from './constants';
import { result, siteScope, type ICheck, type ICheckContext } from './types';

/** Recent files whose permissions are read when the search property is not available. */
export const FALLBACK_FILES: number = 10;

export function evaluateExternalSharing(count: number, items: IEvidenceItem[], partial: boolean = false): ICheckResult {
  const state = count === 0 ? 'pass' : count >= THRESHOLDS.externalFilesFail ? 'fail' : 'warning';
  return result('externalSharing', state, { count }, items.slice(0, TOP_ITEMS), partial ? { partial } : {});
}

async function fallback(ctx: ICheckContext): Promise<ICheckResult> {
  const recent = await ctx.graph.searchFiles(siteScope(ctx.site), {
    size: FALLBACK_FILES,
    sort: { name: 'LastModifiedTime', isDescending: true }
  });
  const shared: IEvidenceItem[] = [];
  for (const item of recent.items) {
    if (!item.driveId || !item.itemId) {
      continue;
    }
    try {
      if ((await ctx.actions.listExternalPermissions(item.driveId, item.itemId)).length > 0) {
        shared.push(item);
      }
    } catch {
      // skip files we can't read
    }
  }
  return evaluateExternalSharing(shared.length, shared, true);
}

export const externalSharingCheck: ICheck = {
  id: 'externalSharing',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    try {
      const found = await ctx.graph.searchFiles(`${siteScope(ctx.site)} AND ViewableByExternalUsers:true`, { size: TOP_ITEMS });
      return evaluateExternalSharing(found.total, found.items);
    } catch (error) {
      // The managed property may not be queryable in this tenant's schema.
      if (error instanceof GraphError && error.kind === 'badRequest') {
        return fallback(ctx);
      }
      throw error;
    }
  }
};
