/** Shared types for Copilot Site Health. */

export const CHECK_IDS = [
  'ownership',
  'externalSharing',
  'sensitivityLabel',
  'inactivity',
  'storage',
  'staleContent',
  'largeFiles'
] as const;

export type CheckId = (typeof CHECK_IDS)[number];
export type Scope = 'mine' | 'followed' | 'site';
export type HealthStatus = 'healthy' | 'attention' | 'atRisk';
export type Layout = 'table' | 'cards';

/** Tool arguments after validation (see services/normalizeProps). */
export interface INormalizedProps {
  scope: Scope;
  /** Site title or URL; set only when scope is "site". */
  site?: string;
  /** Checks to run, in registry order. Never empty. */
  checks: CheckId[];
  minStatus?: HealthStatus;
  layout: Layout;
}

/** How the site is connected to a Microsoft 365 group. */
export type SiteKind = 'group' | 'noGroup' | 'unknown';

export interface ISite {
  /** Graph site id ("host,siteCollectionId,webId"). */
  id: string;
  title: string;
  webUrl: string;
  kind: SiteKind;
  groupId?: string;
  /** Site lastModifiedDateTime from Graph, ISO. */
  lastModified?: string;
}

export interface IResolvedScope {
  sites: ISite[];
  /** More sites match than the current cap. */
  moreAvailable: boolean;
}

export type CheckState = 'pass' | 'warning' | 'fail' | 'notApplicable' | 'error';

export interface IEvidenceItem {
  id: string;
  name: string;
  webUrl: string;
  /** Bytes, when known. */
  size?: number;
  /** ISO date, when known. */
  modified?: string;
  driveId?: string;
  itemId?: string;
}

export interface ICheckResult {
  check: CheckId;
  state: CheckState;
  /**
   * Numbers behind the result, used for the explanation text and the
   * model context, e.g. { owners: 1 } or { count: 12, total: 40, percent: 30 }.
   */
  metrics: Record<string, number>;
  /** Top items (files, owners) behind the result; at most 5. */
  items: IEvidenceItem[];
  /** The check used a fallback and may miss things. */
  partial?: boolean;
  /** Set when state is "error". */
  errorMessage?: string;
}

export interface ISiteReport {
  site: ISite;
  /** Results received so far, by check. */
  results: Partial<Record<CheckId, ICheckResult>>;
  /** 0–100 once at least one check that applies has finished. */
  score: number | undefined;
  status: HealthStatus | undefined;
  /** All requested checks finished. */
  complete: boolean;
}

/** A finished check that found a problem, with its site. */
export interface IIssue {
  site: ISite;
  result: ICheckResult;
}
