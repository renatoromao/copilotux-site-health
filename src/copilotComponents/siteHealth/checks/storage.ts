import type { ICheckResult } from '../models/types';
import { THRESHOLDS } from './constants';
import { result, type ICheck, type ICheckContext } from './types';

export interface IQuota {
  used?: number;
  total?: number;
}

export function evaluateStorage(quota: IQuota | undefined): ICheckResult {
  const used: number | undefined = quota?.used;
  const total: number | undefined = quota?.total;
  if (typeof used !== 'number' || typeof total !== 'number' || total <= 0) {
    return result('storage', 'notApplicable');
  }
  const percent: number = Math.round((used / total) * 1000) / 10;
  const state = percent >= THRESHOLDS.storageFailPercent ? 'fail' : percent >= THRESHOLDS.storageWarnPercent ? 'warning' : 'pass';
  return result('storage', state, { percent, used, total, warnPercent: THRESHOLDS.storageWarnPercent });
}

export const storageCheck: ICheck = {
  id: 'storage',
  async run(ctx: ICheckContext): Promise<ICheckResult> {
    const drive = await ctx.graph.get<{ quota?: IQuota }>(`/sites/${encodeURIComponent(ctx.site.id)}/drive?$select=quota`);
    return evaluateStorage(drive?.quota);
  }
};
