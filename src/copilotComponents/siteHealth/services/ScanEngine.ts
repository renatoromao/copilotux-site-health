/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CheckId, ICheckResult, IEvidenceItem, ISite } from '../models/types';
import { SCAN_CONCURRENCY } from '../checks/constants';
import { CHECKS } from '../checks/registry';
import type { ICheck, ICheckContext, IGroupData } from '../checks/types';
import { result } from '../checks/types';
import type { ActionService } from './ActionService';
import { GraphError, type GraphService } from './GraphService';
import type { SiteService } from './SiteService';
import type { SpRestService } from './SpRestService';

export interface IScanDeps {
  graph: GraphService;
  sites: SiteService;
  actions: ActionService;
  sp: SpRestService | undefined;
  /** Override the check modules (tests). */
  checks?: Partial<Record<CheckId, ICheck>>;
  now?: () => Date;
  concurrency?: number;
}

/** Cancels a running scan: no new checks start once it is cancelled. */
export interface ICancelToken {
  readonly cancelled: boolean;
}

export type ResultListener = (site: ISite, result: ICheckResult) => void;

/** Runs tasks with at most `limit` in flight; stops starting new ones when cancelled. */
export async function runPool(tasks: Array<() => Promise<void>>, limit: number, token?: ICancelToken): Promise<void> {
  let next: number = 0;
  const worker = async (): Promise<void> => {
    while (next < tasks.length && !token?.cancelled) {
      const task: () => Promise<void> = tasks[next++];
      await task();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker));
}

/* Maps Graph user objects to evidence items (people only, no service principals). */
export function mapOwners(raw: any): IEvidenceItem[] {
  const list: any[] = Array.isArray(raw?.value) ? raw.value : [];
  return list
    .filter((o) => typeof o?.id === 'string' && (!o['@odata.type'] || o['@odata.type'] === '#microsoft.graph.user'))
    .map((o) => ({
      id: o.id,
      name: o.displayName || o.mail || o.id,
      webUrl: o.mail ? `mailto:${o.mail}` : ''
    }));
}

export function mapLabels(raw: any): string[] {
  const list: any[] = Array.isArray(raw?.assignedLabels) ? raw.assignedLabels : [];
  return list.map((l) => String(l?.displayName || l?.labelId || '')).filter((l) => l.length > 0);
}

function errorText(status: number): string {
  return status === 403 || status === 401 ? 'Access denied' : `Graph returned ${status}`;
}

/**
 * Runs the checks for a set of sites: in parallel with a concurrency limit,
 * each result reported as soon as it finishes, cached for the session.
 * A failed check becomes an "error" result instead of failing the site.
 */
export class ScanEngine {
  private readonly _deps: IScanDeps;
  private readonly _results: Map<string, Promise<ICheckResult>> = new Map();
  private readonly _sites: Map<string, Promise<ISite>> = new Map();
  private readonly _groups: Map<string, Promise<IGroupData>> = new Map();

  public constructor(deps: IScanDeps) {
    this._deps = deps;
  }

  /** Forgets cached results for a site (after a fix, or on re-scan). */
  public invalidate(siteId?: string): void {
    if (!siteId) {
      this._results.clear();
      this._groups.clear();
      return;
    }
    for (const key of Array.from(this._results.keys())) {
      if (key.startsWith(`${siteId}|`)) {
        this._results.delete(key);
      }
    }
    this._groups.delete(siteId);
  }

  /** The site with its group resolved (cached). */
  public resolveSite(site: ISite): Promise<ISite> {
    let pending: Promise<ISite> | undefined = this._sites.get(site.id);
    if (!pending) {
      pending = this._deps.sites.ensureGroup(site);
      this._sites.set(site.id, pending);
    }
    return pending;
  }

  public async scan(sites: ISite[], checks: CheckId[], onResult: ResultListener, token?: ICancelToken): Promise<void> {
    const tasks: Array<() => Promise<void>> = [];
    for (const site of sites) {
      for (const check of checks) {
        tasks.push(async () => {
          const resolved: ISite = await this.resolveSite(site);
          const r: ICheckResult = await this.runCheck(resolved, check);
          if (!token?.cancelled) {
            onResult(resolved, r);
          }
        });
      }
    }
    await runPool(tasks, this._deps.concurrency ?? SCAN_CONCURRENCY, token);
  }

  /** One check for one site; never rejects. */
  public runCheck(site: ISite, check: CheckId): Promise<ICheckResult> {
    const key: string = `${site.id}|${check}`;
    let pending: Promise<ICheckResult> | undefined = this._results.get(key);
    if (!pending) {
      pending = this._run(site, check);
      this._results.set(key, pending);
      // Don't cache failures: a re-scan should try again.
      pending.then(
        (r) => r.state === 'error' && this._results.get(key) === pending && this._results.delete(key),
        () => undefined
      );
    }
    return pending;
  }

  private async _run(site: ISite, check: CheckId): Promise<ICheckResult> {
    const impl: ICheck | undefined = this._deps.checks?.[check] ?? CHECKS[check];
    const ctx: ICheckContext = {
      site,
      graph: this._deps.graph,
      sp: this._deps.sp,
      actions: this._deps.actions,
      now: this._deps.now?.() ?? new Date(),
      group: () => this._group(site)
    };
    try {
      return await impl.run(ctx);
    } catch (error) {
      const message: string = error instanceof GraphError ? error.message : String((error as Error)?.message ?? error);
      return result(check, 'error', {}, [], { errorMessage: message });
    }
  }

  private _group(site: ISite): Promise<IGroupData> {
    let pending: Promise<IGroupData> | undefined = this._groups.get(site.id);
    if (!pending) {
      pending = this._loadGroup(site);
      this._groups.set(site.id, pending);
    }
    return pending;
  }

  private async _loadGroup(site: ISite): Promise<IGroupData> {
    const id: string = encodeURIComponent(site.groupId ?? '');
    const responses = await this._deps.graph.batch([
      { id: 'owners', url: `/groups/${id}/owners?$select=id,displayName,mail&$top=100` },
      { id: 'labels', url: `/groups/${id}?$select=assignedLabels` }
    ]);
    const owners = responses.get('owners');
    const labels = responses.get('labels');
    return {
      owners: owners?.status === 200 ? mapOwners(owners.body) : [],
      labels: labels?.status === 200 ? mapLabels(labels.body) : [],
      ...(owners?.status !== 200 ? { ownersError: errorText(owners?.status ?? 0) } : {}),
      ...(labels?.status !== 200 ? { labelsError: errorText(labels?.status ?? 0) } : {})
    };
  }
}
