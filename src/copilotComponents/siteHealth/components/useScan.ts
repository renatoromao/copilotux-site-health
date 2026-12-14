import * as React from 'react';

import { SITE_CAP } from '../checks/constants';
import { buildReport } from '../checks/scoring';
import type { ICheckResult, INormalizedProps, ISite, ISiteReport } from '../models/types';
import { toGraphError, type GraphError } from '../services/GraphService';
import type { IServices } from './ISiteHealthProps';

export type ScanPhase = 'resolving' | 'scanning' | 'done' | 'error';

export interface IScanState {
  phase: ScanPhase;
  /** Reports in the order the sites were resolved. */
  reports: ISiteReport[];
  moreAvailable: boolean;
  error?: GraphError;
  scannedAt?: Date;
  /** Finished checks out of all requested (sites × checks). */
  progress: { done: number; total: number };
  /** Sites being re-checked after a fix. */
  rechecking: string[];
  /**
   * Results of the previous scan, kept on screen (dimmed) while a re-scan runs,
   * so the page doesn't drop to a skeleton and jump back.
   */
  previous?: ISiteReport[];
}

type Action =
  | { type: 'start' }
  | { type: 'resolved'; sites: ISite[]; moreAvailable: boolean }
  | { type: 'result'; site: ISite; result: ICheckResult }
  | { type: 'done' }
  | { type: 'error'; error: GraphError }
  | { type: 'recheck'; siteId: string }
  | { type: 'recheckDone'; siteId: string };

const INITIAL: IScanState = { phase: 'resolving', reports: [], moreAvailable: false, progress: { done: 0, total: 0 }, rechecking: [] };

function countDone(reports: ISiteReport[]): number {
  return reports.reduce((n, r) => n + Object.keys(r.results).length, 0);
}

export function scanReducer(checks: INormalizedProps['checks']): (state: IScanState, action: Action) => IScanState {
  return (state: IScanState, action: Action): IScanState => {
    switch (action.type) {
      case 'start': {
        const previous: ISiteReport[] | undefined = state.previous ?? (state.reports.length > 0 && state.phase !== 'error' ? state.reports : undefined);
        return { ...INITIAL, previous };
      }
      case 'resolved': {
        const reports: ISiteReport[] = action.sites.map((site) => buildReport({ site, results: {} }, checks));
        return { ...state, phase: 'scanning', reports, moreAvailable: action.moreAvailable, progress: { done: 0, total: reports.length * checks.length } };
      }
      case 'result': {
        const reports: ISiteReport[] = state.reports.map((r) =>
          r.site.id === action.site.id
            ? buildReport({ site: action.site, results: { ...r.results, [action.result.check]: action.result } }, checks)
            : r
        );
        return { ...state, reports, progress: { ...state.progress, done: countDone(reports) } };
      }
      case 'done':
        return { ...state, phase: 'done', scannedAt: new Date(), previous: undefined };
      case 'error':
        return { ...state, phase: 'error', error: action.error, previous: undefined };
      case 'recheck': {
        const reports: ISiteReport[] = state.reports.map((r) => (r.site.id === action.siteId ? buildReport({ site: r.site, results: {} }, checks) : r));
        return { ...state, reports, rechecking: [...state.rechecking, action.siteId], progress: { ...state.progress, done: countDone(reports) } };
      }
      case 'recheckDone':
        return { ...state, rechecking: state.rechecking.filter((id) => id !== action.siteId), scannedAt: new Date() };
    }
  };
}

/** What to show: the previous results while a re-scan runs, the live ones otherwise. */
export function visibleReports(state: IScanState): ISiteReport[] {
  return state.previous ?? state.reports;
}

export interface IScanApi {
  state: IScanState;
  /** Forgets cached results and scans everything again. */
  rescan(): void;
  /** Re-runs the checks of one site (after a fix). */
  recheck(siteId: string): void;
  /** Raises the site cap by another SITE_CAP and scans the new sites. */
  scanMore(): void;
}

/** Resolves the sites in scope and streams check results into state. */
export function useScan(services: IServices, props: INormalizedProps): IScanApi {
  const reducer = React.useMemo(() => scanReducer(props.checks), [props.checks.join(',')]);
  const [state, dispatch] = React.useReducer(reducer, INITIAL);
  const [limit, setLimit] = React.useState<number>(SITE_CAP);
  const [generation, setGeneration] = React.useState<number>(0);
  const stateRef = React.useRef<IScanState>(state);
  stateRef.current = state;

  React.useEffect(() => {
    const token = { cancelled: false };
    dispatch({ type: 'start' });
    (async () => {
      try {
        const scope = await services.sites.resolve(props, limit);
        if (token.cancelled) {
          return;
        }
        dispatch({ type: 'resolved', sites: scope.sites, moreAvailable: scope.moreAvailable });
        await services.engine.scan(scope.sites, props.checks, (site, result) => dispatch({ type: 'result', site, result }), token);
        if (!token.cancelled) {
          dispatch({ type: 'done' });
        }
      } catch (error) {
        if (!token.cancelled) {
          dispatch({ type: 'error', error: toGraphError(error) });
        }
      }
    })().catch(() => undefined);
    return () => {
      token.cancelled = true;
    };
  }, [services, JSON.stringify(props), limit, generation]);

  const rescan = React.useCallback(() => {
    services.engine.invalidate();
    setGeneration((g) => g + 1);
  }, [services]);

  const recheck = React.useCallback(
    (siteId: string) => {
      const report: ISiteReport | undefined = stateRef.current.reports.find((r) => r.site.id === siteId);
      if (!report) {
        return;
      }
      services.engine.invalidate(siteId);
      dispatch({ type: 'recheck', siteId });
      services.engine
        .scan([report.site], props.checks, (site, result) => dispatch({ type: 'result', site, result }))
        .catch(() => undefined)
        .then(() => dispatch({ type: 'recheckDone', siteId }))
        .catch(() => undefined);
    },
    [services, props.checks.join(',')]
  );

  const scanMore = React.useCallback(() => setLimit((l) => l + SITE_CAP), []);

  return { state, rescan, recheck, scanMore };
}
