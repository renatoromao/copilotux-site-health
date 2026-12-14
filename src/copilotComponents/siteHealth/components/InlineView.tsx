import * as React from 'react';
import { Button, Link, Text, makeStyles, mergeClasses, tokens, type GriffelStyle } from '@fluentui/react-components';
import { FullScreenMaximize16Regular } from '@fluentui/react-icons';

import type { INormalizedProps, ISiteReport } from '../models/types';
import { byScore, filterByStatus, siteIssues, summarize } from '../checks/scoring';
import { format } from '../services/format';
import { IssueActions } from './IssueActions';
import { useSiteHealth } from './SiteHealthContext';
import { CheckStateIcon, PortfolioBar, ScoreRing, StatusPill } from './StatusVisuals';
import { EmptyState, ErrorState, ScanProgress, SitesSkeleton } from './StatusViews';
import {
  ROW_ACTIONS_CLASS,
  dividedList,
  metaSeparator,
  row,
  rowActions,
  rowDescription,
  rowMeta,
  rowRevealsActions,
  rowText,
  rowTitle
} from './sharedStyles';
import { checkName, resultText, scopeLabel, statusLabel } from './labels';
import type { IScanApi } from './useScan';

const useStyles = makeStyles({
  root: {
    // The layout follows the Copilot frame, not the window.
    containerType: 'inline-size',
    containerName: 'inline',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1
  },
  header: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  title: {
    margin: 0,
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
    textWrap: 'balance'
  } as GriffelStyle,
  summary: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200, fontVariantNumeric: 'tabular-nums' },
  list: dividedList,
  row: { ...row, ...rowRevealsActions },
  rowTop: { alignItems: 'flex-start' },
  rowText,
  rowTitle,
  meta: rowMeta,
  description: rowDescription,
  actions: rowActions,
  sep: metaSeparator,
  // In a narrow frame the badge moves under the text, so the site name keeps its width.
  status: { flexShrink: 0, '@container inline (max-width: 480px)': { display: 'none' } },
  statusInline: { display: 'none', '@container inline (max-width: 480px)': { display: 'flex', marginTop: tokens.spacingVerticalXXS } },
  link: { alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: tokens.fontSizeBase200 },
  scorecard: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL },
  scorecardTitle: {
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  icon: { display: 'inline-flex', paddingTop: tokens.spacingVerticalXXS },
  footer: { display: 'flex', justifyContent: 'flex-end' }
});

function Footer(p: { canGoFullScreen: boolean; onOpen: () => void }): React.ReactElement | undefined {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  if (!p.canGoFullScreen) {
    return undefined;
  }
  return (
    <div className={styles.footer}>
      <Button appearance="primary" icon={<FullScreenMaximize16Regular />} onClick={p.onOpen}>
        {strings.OpenFullReport}
      </Button>
    </div>
  );
}

/** One site: score ring, status and the top 3 issues with one action each. */
function SiteScorecard(p: { report: ISiteReport }): React.ReactElement {
  const styles = useStyles();
  const { strings, locale, host } = useSiteHealth();
  const { report } = p;
  const issues = siteIssues(report).slice(0, 3);
  return (
    <>
      <div className={styles.scorecard}>
        <ScoreRing score={report.score} status={report.status} size={64} label={format(strings.ScoreLabel, report.score ?? '—', statusLabel(report.status, strings))} />
        <div className={styles.rowText}>
          <Text className={styles.scorecardTitle}>{report.site.title}</Text>
          <Link
            href={report.site.webUrl}
            onClick={(e) => {
              e.preventDefault();
              host.openLink(report.site.webUrl).catch(() => undefined);
            }}
            className={styles.link}
          >
            {report.site.webUrl.replace(/^https:\/\//, '')}
          </Link>
          <div>
            <StatusPill status={report.complete ? report.status : undefined} />
          </div>
        </div>
      </div>
      {report.complete && issues.length === 0 && <EmptyState healthy title={strings.SiteHealthyTitle} body={strings.SiteHealthyBody} />}
      {issues.length > 0 && (
        <ul className={styles.list} aria-label={strings.IssuesLabel}>
          {issues.map((issue) => (
            <li key={issue.check} className={mergeClasses(styles.row, styles.rowTop)}>
              <span className={styles.icon}>
                <CheckStateIcon state={issue.state} />
              </span>
              <span className={styles.rowText}>
                <Text weight="semibold">{checkName(issue.check, strings)}</Text>
                <Text className={styles.description}>{resultText(issue, strings, locale)}</Text>
              </span>
              <span className={mergeClasses(styles.actions, ROW_ACTIONS_CLASS)}>
                <IssueActions report={report} result={issue} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Portfolio: counts, bar and the 3 sites with the lowest score. */
function Portfolio(p: { reports: ISiteReport[]; minStatus: INormalizedProps['minStatus'] }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const { strings, locale } = ctx;
  const summary = summarize(p.reports);
  const lowest: ISiteReport[] = filterByStatus(p.reports, p.minStatus ?? 'attention')
    .filter((r) => r.complete && r.status !== 'healthy')
    .sort(byScore)
    .slice(0, 3);
  const done: boolean = summary.pending === 0;
  return (
    <>
      <PortfolioBar summary={summary} />
      {/* Rows arrive as sites finish; hold their place so the frame doesn't grow in jumps. */}
      {!done && lowest.length === 0 && <SitesSkeleton rows={3} />}
      {done && lowest.length === 0 && (
        <EmptyState healthy title={format(strings.AllHealthyTitle, summary.total)} body={strings.AllHealthyBody} />
      )}
      {lowest.length > 0 && (
        <ul className={styles.list} aria-label={strings.LowestSitesLabel}>
          {lowest.map((r) => {
            const top = siteIssues(r)[0];
            return (
              <li key={r.site.id} className={styles.row}>
                <ScoreRing score={r.score} status={r.status} size={36} label={format(strings.ScoreLabel, r.score ?? '—', statusLabel(r.status, strings))} />
                <span className={styles.rowText}>
                  <button type="button" className={styles.rowTitle} onClick={() => ctx.openDetail(r.site.id)}>
                    {r.site.title}
                  </button>
                  {top && (
                    <Text className={styles.meta}>
                      {checkName(top.check, strings)}
                      <span className={styles.sep} aria-hidden="true">·</span>
                      {resultText(top, strings, locale)}
                    </Text>
                  )}
                  <span className={styles.statusInline}>
                    <StatusPill status={r.status} size="small" />
                  </span>
                </span>
                <span className={styles.status}>
                  <StatusPill status={r.status} size="small" />
                </span>
                {top && (
                  <span className={mergeClasses(styles.actions, ROW_ACTIONS_CLASS)}>
                    <IssueActions report={r} result={top} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function InlineView(p: { props: INormalizedProps; scan: IScanApi; canGoFullScreen: boolean; onOpenFull: () => void }): React.ReactElement {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  const { state } = p.scan;
  const summary = summarize(state.reports);
  const single: boolean = p.props.scope === 'site';

  let body: React.ReactNode;
  if (state.phase === 'error') {
    body = <ErrorState error={state.error} site={p.props.site} onRetry={p.scan.rescan} />;
  } else if (state.phase === 'resolving') {
    body = <SitesSkeleton rows={single ? 2 : 3} />;
  } else if (state.reports.length === 0) {
    body = <EmptyState title={strings.NoSitesTitle} body={p.props.scope === 'followed' ? strings.NoSitesFollowed : strings.NoSitesOwned} />;
  } else if (single) {
    body = <SiteScorecard report={state.reports[0]} />;
  } else {
    body = <Portfolio reports={state.reports} minStatus={p.props.minStatus} />;
  }

  return (
    <section className={styles.root} aria-label={strings.ComponentLabel} aria-busy={state.phase === 'resolving' || state.phase === 'scanning'}>
      <div className={styles.header}>
        <h2 className={styles.title}>{single ? strings.SiteHealthTitle : strings.PortfolioTitle}</h2>
        {!single && state.reports.length > 0 && (
          <Text className={styles.summary}>
            {summary.pending > 0
              ? format(strings.PortfolioScanning, summary.total)
              : format(strings.PortfolioSummary, summary.total, summary.healthy, summary.attention, summary.atRisk)}
            {state.moreAvailable ? ` · ${strings.MoreSitesNote}` : ''}
          </Text>
        )}
        {!single && state.reports.length === 0 && state.phase !== 'error' && (
          <Text className={styles.summary}>
            {scopeLabel(p.props, strings)}
          </Text>
        )}
      </div>
      {state.phase === 'scanning' && <ScanProgress done={state.progress.done} total={state.progress.total} sites={state.reports.length} />}
      {body}
      {state.phase !== 'error' && state.reports.length > 0 && <Footer canGoFullScreen={p.canGoFullScreen} onOpen={p.onOpenFull} />}
    </section>
  );
}
