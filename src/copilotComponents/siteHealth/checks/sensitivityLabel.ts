import type { ICheckResult } from '../models/types';
import { result, type ICheck, type ICheckContext } from './types';

export function evaluateLabel(labels: string[]): ICheckResult {
  return result('sensitivityLabel', labels.length > 0 ? 'pass' : 'fail', { labels: labels.length }, labels.map((name, i) => ({ id: `label-${i}`, name, webUrl: '' })));
}

export const sensitivityLabelCheck: ICheck = {
  id: 'sensitivityLabel',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    if (ctx.site.kind !== 'group') {
      // Site-level labels on sites without a group are not readable with delegated Graph v1.0.
      return result('sensitivityLabel', ctx.site.kind === 'noGroup' ? 'notApplicable' : 'error', {}, [], {
        errorMessage: ctx.site.kind === 'unknown' ? 'Could not tell which group the site belongs to' : undefined
      });
    }
    const group = await ctx.group();
    if (group.labelsError) {
      return result('sensitivityLabel', 'error', {}, [], { errorMessage: group.labelsError });
    }
    return evaluateLabel(group.labels);
  }
};
