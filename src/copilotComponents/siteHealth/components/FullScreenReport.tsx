import * as React from 'react';
import { Button, ProgressBar, Tab, TabList, Text, Tooltip, makeStyles, mergeClasses, tokens, type GriffelStyle } from '@fluentui/react-components';
import { ArrowClockwise16Regular, Grid16Regular, Table16Regular } from '@fluentui/react-icons';

import type { HealthStatus, INormalizedProps, ISiteReport, Layout } from '../models/types';
import { allIssues, filterByStatus, summarize } from '../checks/scoring';
import { format } from '../services/format';
import { IssuesView } from './IssuesView';
import { SiteDetailBody, SiteDetailHeader } from './SiteDetail';
import { SiteCards } from './SiteCards';
import { useSiteHealth } from './SiteHealthContext';
import { SitesTable } from './SitesTable';
import { PortfolioBar } from './StatusVisuals';
import { EmptyState, ErrorState, ScanProgress, SitesSkeleton } from './StatusViews';
import { scopeLabel } from './labels';
import { chip, chipSelected, count, metaSeparator, refreshing, segment, segmentSelected, segmentedTrack } from './sharedStyles';
import { visibleReports, type IScanApi } from './useScan';

const useStyles = makeStyles({
  root: {
    // The layout follows the Copilot frame, not the window.
    containerType: 'inline-size',
    containerName: 'report',
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    gap: tokens.spacingVerticalL,
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    minHeight: 0,
    '@container report (max-width: 760px)': { padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalL}` }
  },
  header: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: tokens.spacingHorizontalL },
  titles: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  title: {
    margin: 0,
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '-0.01em',
    textWrap: 'balance'
  } as GriffelStyle,
  meta: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200, fontVariantNumeric: 'tabular-nums' },
  sep: metaSeparator,
  // Keeps the bar a readable length on wide screens.
  bar: { maxWidth: '480px' },
  controls: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke3}`,
    '@container report (max-width: 760px)': { flexDirection: 'column', alignItems: 'flex-start', borderBottom: 'none' }
  },
  tabCount: { ...count, marginInlineStart: tokens.spacingHorizontalXS },
  tools: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: tokens.spacingHorizontalM, paddingBottom: tokens.spacingVerticalXS },
  chips: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalXS },
  chip,
  chipSelected,
  chipCount: count,
  chipCountSelected: { color: tokens.colorBrandForeground2 },
  track: segmentedTrack,
  segment,
  segmentSelected,
  body: { flexGrow: 1, overflowY: 'auto', minHeight: 0 },
  refreshing,
  refreshBar: { marginBottom: tokens.spacingVerticalS },
  more: { display: 'flex', justifyContent: 'center', padding: tokens.spacingVerticalL }
});

type View = 'sites' | 'issues';
type Filter = 'all' | HealthStatus;

/** Single choice among a few values, drawn as chips: role radiogroup, arrow keys move. */
function rovingRadioKeys<T>(values: T[], current: T, set: (v: T) => void): (e: React.KeyboardEvent) => void {
  return (e) => {
    const step: number = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) {
      return;
    }
    e.preventDefault();
    const next: number = (values.indexOf(current) + step + values.length) % values.length;
    set(values[next]);
    const buttons = (e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons[next]?.focus();
  };
}

export function FullScreenReport(p: { props: INormalizedProps; scan: IScanApi }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const { state } = p.scan;
  const [view, setView] = React.useState<View>('sites');
  const [layout, setLayout] = React.useState<Layout>(p.props.layout);
  const [filter, setFilter] = React.useState<Filter>(p.props.minStatus ?? 'all');

  const reports: ISiteReport[] = visibleReports(state);
  const isRefreshing: boolean = !!state.previous;
  const busy: boolean = state.phase === 'resolving' || state.phase === 'scanning';
  const single: boolean = p.props.scope === 'site' && reports.length === 1;
  const visible = filterByStatus(reports, filter === 'all' ? undefined : filter);
  const summary = summarize(reports);
  const issueCount: number = allIssues(visible).length;
  const scannedAt: string = state.scannedAt ? state.scannedAt.toLocaleTimeString(ctx.locale, { hour: '2-digit', minute: '2-digit' }) : '';

  const filters: Array<[Filter, string, number]> = [
    ['all', s.FilterAll, summary.total],
    ['attention', s.FilterAttention, summary.attention + summary.atRisk],
    ['atRisk', s.FilterAtRisk, summary.atRisk]
  ];
  const onFilterKey = rovingRadioKeys(
    filters.map(([v]) => v),
    filter,
    setFilter
  );
  const layouts: Array<[Layout, string, React.ReactElement]> = [
    ['table', s.LayoutTable, <Table16Regular key="t" />],
    ['cards', s.LayoutCards, <Grid16Regular key="c" />]
  ];
  const onLayoutKey = rovingRadioKeys(
    layouts.map(([v]) => v),
    layout,
    setLayout
  );
  const clearFilter = { label: s.ClearFilter, run: () => setFilter('all') };

  let body: React.ReactNode;
  if (state.phase === 'error') {
    body = <ErrorState error={state.error} site={p.props.site} onRetry={p.scan.rescan} />;
  } else if (state.phase === 'resolving' && !isRefreshing) {
    body = <SitesSkeleton rows={6} />;
  } else if (reports.length === 0) {
    body = <EmptyState title={s.NoSitesTitle} body={p.props.scope === 'followed' ? s.NoSitesFollowed : s.NoSitesOwned} />;
  } else if (single) {
    body = <SiteDetailBody report={reports[0]} checks={p.props.checks} />;
  } else if (view === 'issues') {
    body = <IssuesView reports={visible} onClearFilter={filter === 'all' ? undefined : clearFilter.run} />;
  } else if (visible.length === 0) {
    body = <EmptyState title={s.NoMatchTitle} body={s.NoMatchBody} action={clearFilter} />;
  } else {
    body = layout === 'cards' ? <SiteCards reports={visible} /> : <SitesTable reports={visible} checks={p.props.checks} />;
  }

  const metaParts: string[] = [];
  if (!single) {
    metaParts.push(scopeLabel(p.props, s));
    if (reports.length > 0) {
      metaParts.push(format(reports.length === 1 ? s.SiteCountOne : s.SiteCount, reports.length));
    }
  }
  if (scannedAt) {
    metaParts.push(format(s.ScannedAt, scannedAt));
  }

  return (
    <section className={styles.root} aria-label={s.ComponentLabel} aria-busy={busy}>
      <div className={styles.header}>
        <div className={styles.titles}>
          <h2 className={styles.title}>{single ? <SiteDetailHeader report={reports[0]} size={56} /> : s.PortfolioTitle}</h2>
          {metaParts.length > 0 && (
            <Text className={styles.meta}>
              {metaParts.map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 && (
                    <span className={styles.sep} aria-hidden="true">
                      ·
                    </span>
                  )}
                  {part}
                </React.Fragment>
              ))}
            </Text>
          )}
        </div>
        <Tooltip content={s.SearchLagNote} relationship="description">
          <Button icon={<ArrowClockwise16Regular />} onClick={p.scan.rescan} disabled={busy}>
            {s.Rescan}
          </Button>
        </Tooltip>
      </div>

      {!single && reports.length > 1 && (
        <div className={styles.bar}>
          <PortfolioBar summary={summary} />
        </div>
      )}
      {state.phase === 'scanning' && !isRefreshing && <ScanProgress done={state.progress.done} total={state.progress.total} sites={state.reports.length} />}

      {!single && reports.length > 0 && (
        <div className={styles.controls}>
          <TabList selectedValue={view} onTabSelect={(_e, d) => setView(d.value as View)} size="small">
            <Tab value="sites">{s.TabSites}</Tab>
            <Tab value="issues">
              {s.TabIssues}
              <span className={styles.tabCount}>{issueCount}</span>
            </Tab>
          </TabList>
          <div className={styles.tools}>
            <div className={styles.chips} role="radiogroup" aria-label={s.StatusFilterLabel} onKeyDown={onFilterKey}>
              {filters.map(([value, label, n]) => {
                const selected: boolean = filter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    className={mergeClasses(styles.chip, selected && styles.chipSelected)}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                    <span className={mergeClasses(styles.chipCount, selected && styles.chipCountSelected)}>{n}</span>
                  </button>
                );
              })}
            </div>
            {view === 'sites' && (
              <div className={styles.track} role="radiogroup" aria-label={s.LayoutLabel} onKeyDown={onLayoutKey}>
                {layouts.map(([value, label, icon]) => {
                  const selected: boolean = layout === value;
                  return (
                    <Tooltip key={value} content={label} relationship="label">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        className={mergeClasses(styles.segment, selected && styles.segmentSelected)}
                        onClick={() => setLayout(value)}
                      >
                        {icon}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <div className={styles.body}>
        {isRefreshing && <ProgressBar className={styles.refreshBar} thickness="medium" value={state.progress.total ? state.progress.done / state.progress.total : undefined} aria-label={s.ScanProgressLabel} />}
        <div className={isRefreshing ? styles.refreshing : undefined}>{body}</div>
        {state.moreAvailable && state.phase === 'done' && (
          <div className={styles.more}>
            <Button onClick={p.scan.scanMore}>{s.ScanMore}</Button>
          </div>
        )}
      </div>
    </section>
  );
}
