import * as React from 'react';
import { Text, makeStyles, tokens } from '@fluentui/react-components';

import type { ISiteReport } from '../models/types';
import { byScore, siteIssues } from '../checks/scoring';
import { format } from '../services/format';
import { useSiteHealth } from './SiteHealthContext';
import { CheckStateIcon, ScoreRing, StatusPill } from './StatusVisuals';
import { checkName, statusLabel } from './labels';
import { count, rowMeta, rowTitle } from './sharedStyles';

const useStyles = makeStyles({
  grid: {
    display: 'grid',
    // Narrowest card that still fits a site title and the status badge.
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
    gap: tokens.spacingHorizontalM,
    margin: 0,
    padding: `${tokens.spacingVerticalS} 0`,
    listStyleType: 'none'
  },
  // A site is a real object here, so it gets a border; no resting shadow.
  card: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    height: '100%',
    boxSizing: 'border-box',
    padding: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    transitionProperty: 'border-color',
    transitionDuration: tokens.durationFaster,
    ':hover': { border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1Hover}` },
    '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' }
  },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, minWidth: 0 },
  headText: { display: 'flex', flexDirection: 'column', minWidth: 0, gap: tokens.spacingVerticalXXS },
  title: rowTitle,
  meta: rowMeta,
  issues: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, margin: 0, padding: 0, listStyleType: 'none' },
  issue: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS, fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200 },
  none: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  footer: { marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacingHorizontalS },
  count
});

export function SiteCards(p: { reports: ISiteReport[] }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  return (
    <ul className={styles.grid} aria-label={s.SitesTableLabel}>
      {[...p.reports].sort(byScore).map((r) => {
        const issues = siteIssues(r);
        return (
          <li key={r.site.id} className={styles.card}>
            <div className={styles.head}>
              <ScoreRing score={r.score} status={r.status} size={44} label={format(s.ScoreLabel, r.score ?? '—', statusLabel(r.status, s))} />
              <div className={styles.headText}>
                {/* The title stretches over the card, so the whole card opens the detail. */}
                <button type="button" className={styles.title} onClick={() => ctx.openDetail(r.site.id)}>
                  {r.site.title}
                </button>
                <Text className={styles.meta}>{r.site.webUrl.replace(/^https:\/\/[^/]+/, '')}</Text>
              </div>
            </div>
            {issues.length === 0 && r.complete ? (
              <Text className={styles.none}>{s.NoIssues}</Text>
            ) : (
              <ul className={styles.issues}>
                {issues.slice(0, 3).map((i) => (
                  <li key={i.check} className={styles.issue}>
                    <CheckStateIcon state={i.state} />
                    {checkName(i.check, s)}
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.footer}>
              <StatusPill status={r.complete ? r.status : undefined} size="small" />
              {issues.length > 3 && <span className={styles.count}>{format(s.MoreIssues, issues.length - 3)}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
