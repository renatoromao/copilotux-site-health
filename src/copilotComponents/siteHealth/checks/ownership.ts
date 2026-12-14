import type { ICheckResult, IEvidenceItem } from '../models/types';
import { THRESHOLDS, TOP_ITEMS } from './constants';
import { result, type ICheck, type ICheckContext } from './types';

/** Fewer than 2 owners is a warning; no owner at all is a failure. */
export function evaluateOwnership(owners: IEvidenceItem[], source: 'group' | 'admins'): ICheckResult {
  const count: number = owners.length;
  const state = count === 0 ? 'fail' : count < THRESHOLDS.minOwners ? 'warning' : 'pass';
  return result('ownership', state, { owners: count, minOwners: THRESHOLDS.minOwners, admins: source === 'admins' ? 1 : 0 }, owners.slice(0, TOP_ITEMS));
}

export const ownershipCheck: ICheck = {
  id: 'ownership',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    if (ctx.site.kind === 'group') {
      const group = await ctx.group();
      if (group.ownersError) {
        return result('ownership', 'error', {}, [], { errorMessage: group.ownersError });
      }
      return evaluateOwnership(group.owners, 'group');
    }
    // Sites without a group (communication sites): use site collection admins.
    if (!ctx.sp) {
      return result('ownership', ctx.site.kind === 'noGroup' ? 'notApplicable' : 'error', {}, [], {
        errorMessage: 'SharePoint REST is not available'
      });
    }
    const admins = await ctx.sp.getSiteAdmins(ctx.site.webUrl);
    return evaluateOwnership(
      admins.map((a, i) => ({ id: a.email ?? `${i}-${a.name}`, name: a.name, webUrl: a.email ? `mailto:${a.email}` : '' })),
      'admins'
    );
  }
};
