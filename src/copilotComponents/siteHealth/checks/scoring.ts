import { CHECK_IDS, type CheckId, type CheckState, type HealthStatus, type ICheckResult, type IIssue, type ISiteReport } from '../models/types';
import { STATUS_BOUNDS, STATUS_RANK, WEIGHTS } from './constants';

export const SEVERITY: Partial<Record<CheckState, number>> = { pass: 0, warning: 0.5, fail: 1 };

export function statusFor(score: number): HealthStatus {
  return score >= STATUS_BOUNDS.healthy ? 'healthy' : score >= STATUS_BOUNDS.attention ? 'attention' : 'atRisk';
}

/**
 * score = 100 − Σ(weight × severity), over the checks that ran and apply.
 * When only some checks run, the penalty is scaled to their total weight, so
 * a site checked only for sharing still gets a 0–100 score.
 */
export function computeScore(results: ICheckResult[]): { score: number | undefined; status: HealthStatus | undefined } {
  let weight: number = 0;
  let penalty: number = 0;
  for (const r of results) {
    const severity: number | undefined = SEVERITY[r.state];
    if (severity === undefined) {
      continue;
    }
    weight += WEIGHTS[r.check];
    penalty += WEIGHTS[r.check] * severity;
  }
  if (weight === 0) {
    return { score: undefined, status: undefined };
  }
  const score: number = Math.round(100 - (penalty * 100) / weight);
  return { score, status: statusFor(score) };
}

export function buildReport(report: Pick<ISiteReport, 'site' | 'results'>, checks: CheckId[]): ISiteReport {
  const results: ICheckResult[] = checks.map((c) => report.results[c]).filter((r): r is ICheckResult => r !== undefined);
  const { score, status } = computeScore(results);
  return { ...report, score, status, complete: results.length === checks.length };
}

export function isIssue(r: ICheckResult | undefined): r is ICheckResult {
  return r !== undefined && (r.state === 'warning' || r.state === 'fail');
}

/** Issues of one site, worst first (fail before warning, then by weight). */
function impact(r: ICheckResult): number {
  return (SEVERITY[r.state] ?? 0) * WEIGHTS[r.check];
}

/** Bigger score impact first; on a tie, failures before warnings. */
function worstFirst(a: ICheckResult, b: ICheckResult): number {
  return impact(b) - impact(a) || (SEVERITY[b.state] ?? 0) - (SEVERITY[a.state] ?? 0);
}

export function siteIssues(report: ISiteReport): ICheckResult[] {
  return CHECK_IDS.map((c) => report.results[c])
    .filter(isIssue)
    .sort(worstFirst);
}

/** All issues across sites, worst first. */
export function allIssues(reports: ISiteReport[]): IIssue[] {
  const issues: IIssue[] = [];
  for (const r of reports) {
    for (const result of siteIssues(r)) {
      issues.push({ site: r.site, result });
    }
  }
  return issues.sort((a, b) => worstFirst(a.result, b.result));
}

/** Sites with this status or worse; sites still scanning stay visible. */
export function filterByStatus(reports: ISiteReport[], minStatus: HealthStatus | undefined): ISiteReport[] {
  if (!minStatus) {
    return reports;
  }
  return reports.filter((r) => !r.status || !r.complete || STATUS_RANK[r.status] >= STATUS_RANK[minStatus]);
}

export interface IPortfolioSummary {
  total: number;
  healthy: number;
  attention: number;
  atRisk: number;
  pending: number;
}

export function summarize(reports: ISiteReport[]): IPortfolioSummary {
  const s: IPortfolioSummary = { total: reports.length, healthy: 0, attention: 0, atRisk: 0, pending: 0 };
  for (const r of reports) {
    if (!r.complete || !r.status) {
      s.pending++;
    } else {
      s[r.status]++;
    }
  }
  return s;
}

/** Lowest score first; unscored last. */
export function byScore(a: ISiteReport, b: ISiteReport): number {
  return (a.score ?? 101) - (b.score ?? 101) || a.site.title.localeCompare(b.site.title);
}
