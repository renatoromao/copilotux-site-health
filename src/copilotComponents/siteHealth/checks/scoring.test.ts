import type { CheckId, CheckState, ICheckResult, ISite, ISiteReport } from '../models/types';
import { allIssues, buildReport, byScore, computeScore, filterByStatus, siteIssues, statusFor, summarize } from './scoring';

const r = (check: CheckId, state: CheckState): ICheckResult => ({ check, state, metrics: {}, items: [] });
const site = (id: string): ISite => ({ id, title: id, webUrl: `https://c/sites/${id}`, kind: 'group' });
const report = (id: string, score: number | undefined, complete: boolean = true): ISiteReport => ({
  site: site(id),
  results: {},
  score,
  status: score === undefined ? undefined : statusFor(score),
  complete
});

describe('computeScore', () => {
  it('is 100 when everything passes', () => {
    expect(computeScore([r('ownership', 'pass'), r('storage', 'pass')])).toEqual({ score: 100, status: 'healthy' });
  });
  it('subtracts weight × severity over all seven checks', () => {
    const results = [
      r('ownership', 'fail'), // 20
      r('externalSharing', 'warning'), // 10
      r('sensitivityLabel', 'fail'), // 15
      r('inactivity', 'pass'),
      r('storage', 'pass'),
      r('staleContent', 'warning'), // 5
      r('largeFiles', 'pass')
    ];
    expect(computeScore(results)).toEqual({ score: 50, status: 'attention' });
  });
  it('scales to the checks that ran', () => {
    expect(computeScore([r('externalSharing', 'warning')]).score).toBe(50);
    expect(computeScore([r('externalSharing', 'fail')])).toEqual({ score: 0, status: 'atRisk' });
  });
  it('ignores N/A and errors', () => {
    expect(computeScore([r('ownership', 'notApplicable'), r('storage', 'error'), r('largeFiles', 'pass')]).score).toBe(100);
    expect(computeScore([r('ownership', 'error')])).toEqual({ score: undefined, status: undefined });
  });
});

describe('statusFor', () => {
  it.each([
    [100, 'healthy'],
    [80, 'healthy'],
    [79, 'attention'],
    [50, 'attention'],
    [49, 'atRisk'],
    [0, 'atRisk']
  ])('%i → %s', (score, status) => expect(statusFor(score)).toBe(status));
});

describe('buildReport', () => {
  it('is complete only when every requested check has a result', () => {
    const partial = buildReport({ site: site('a'), results: { ownership: r('ownership', 'pass') } }, ['ownership', 'storage']);
    expect(partial.complete).toBe(false);
    const full = buildReport({ site: site('a'), results: { ownership: r('ownership', 'pass'), storage: r('storage', 'fail') } }, ['ownership', 'storage']);
    // storage fail costs 10 of the 30 points in play
    expect(full).toMatchObject({ complete: true, score: 67, status: 'attention' });
  });
});

describe('issues', () => {
  const a: ISiteReport = {
    ...report('a', 40),
    results: { storage: r('storage', 'fail'), ownership: r('ownership', 'warning'), largeFiles: r('largeFiles', 'pass') }
  };
  const b: ISiteReport = { ...report('b', 60), results: { externalSharing: r('externalSharing', 'fail') } };
  it('lists issues of a site worst first', () => {
    expect(siteIssues(a).map((i) => i.check)).toEqual(['storage', 'ownership']);
  });
  it('lists all issues across sites worst first', () => {
    expect(allIssues([a, b]).map((i) => `${i.site.id}:${i.result.check}`)).toEqual(['b:externalSharing', 'a:storage', 'a:ownership']);
  });
});

describe('portfolio helpers', () => {
  const reports = [report('h', 90), report('a', 60), report('r', 20), report('p', undefined, false)];
  it('filters by minimum status but keeps sites still scanning', () => {
    expect(filterByStatus(reports, 'attention').map((x) => x.site.id)).toEqual(['a', 'r', 'p']);
    expect(filterByStatus(reports, 'atRisk').map((x) => x.site.id)).toEqual(['r', 'p']);
    expect(filterByStatus(reports, undefined)).toHaveLength(4);
  });
  it('summarizes counts', () => {
    expect(summarize(reports)).toEqual({ total: 4, healthy: 1, attention: 1, atRisk: 1, pending: 1 });
  });
  it('sorts by score, unscored last', () => {
    expect([...reports].sort(byScore).map((x) => x.site.id)).toEqual(['r', 'a', 'h', 'p']);
  });
});
