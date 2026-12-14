import type { CheckId, CheckState, ICheckResult, IEvidenceItem, ISite } from '../models/types';
import type { GraphService } from '../services/GraphService';
import type { ActionService } from '../services/ActionService';
import type { SpRestService } from '../services/SpRestService';

/** Group facts several checks share; loaded once per site with one $batch. */
export interface IGroupData {
  owners: IEvidenceItem[];
  /** Sensitivity label names; empty when the group has none. */
  labels: string[];
  ownersError?: string;
  labelsError?: string;
}

export interface ICheckContext {
  /** The site, with kind and groupId resolved as far as possible. */
  site: ISite;
  graph: GraphService;
  sp: SpRestService | undefined;
  actions: ActionService;
  now: Date;
  /** Owners and labels of the site's group (memoized per site). */
  group(): Promise<IGroupData>;
}

export interface ICheck {
  id: CheckId;
  run(ctx: ICheckContext): Promise<ICheckResult>;
}

export function result(
  check: CheckId,
  state: CheckState,
  metrics: Record<string, number> = {},
  items: IEvidenceItem[] = [],
  extra: Partial<ICheckResult> = {}
): ICheckResult {
  return { check, state, metrics, items, ...extra };
}

/** KQL that limits a search to files in the site (the trailing slash keeps /sites/hr from matching /sites/hr2). */
export function siteScope(site: ISite): string {
  const url: string = site.webUrl.replace(/["“”\\]/g, '').replace(/\/+$/, '');
  return `Path:"${url}/" AND IsDocument:true`;
}
