import * as React from 'react';
import {
  Button,
  DrawerBody,
  DrawerHeader,
  DrawerHeaderTitle,
  Link,
  OverlayDrawer,
  Spinner,
  Text,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
  type GriffelStyle
} from '@fluentui/react-components';
import { ArrowClockwise16Regular, Copy16Regular, Dismiss24Regular, Open16Regular, Sparkle16Regular } from '@fluentui/react-icons';

import type { CheckId, ICheckResult, ISiteReport } from '../models/types';
import { WEIGHTS } from '../checks/constants';
import { SEVERITY } from '../checks/scoring';
import { daysSince, format, formatBytes } from '../services/format';
import { EvidenceActions, IssueActions } from './IssueActions';
import { useSiteHealth } from './SiteHealthContext';
import { CheckStateIcon, ScoreRing, StatusPill } from './StatusVisuals';
import { checkName, resultText, statusLabel } from './labels';
import { ROW_ACTIONS_CLASS, count, dividedList, row, rowActions, rowDescription, rowMeta, rowRevealsActions, rowText } from './sharedStyles';

const useStyles = makeStyles({
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, minWidth: 0 },
  headText: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0, gap: tokens.spacingVerticalXXS },
  ellipsis: { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  url: { fontSize: tokens.fontSizeBase200, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  toolbar: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS, marginTop: tokens.spacingVerticalM },
  // Sections are separated by space, not by lines.
  sectionTitle: {
    margin: `${tokens.spacingVerticalXL} 0 ${tokens.spacingVerticalXS}`,
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold
  },
  checks: dividedList,
  check: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, padding: `${tokens.spacingVerticalM} 0` },
  checkHead: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-start' },
  icon: { display: 'inline-flex', paddingTop: tokens.spacingVerticalXXS },
  checkText: { flexGrow: 1, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  description: rowDescription,
  penalty: { ...count, whiteSpace: 'nowrap', paddingTop: tokens.spacingVerticalXXS },
  // Indented by the state icon plus its gap, so files line up with the check's text.
  indent: { paddingLeft: tokens.spacingHorizontalXXL },
  items: dividedList,
  item: { ...row, ...rowRevealsActions, paddingTop: tokens.spacingVerticalXS, paddingBottom: tokens.spacingVerticalXS },
  itemText: rowText,
  itemName: { fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  itemMeta: { ...rowMeta, fontSize: tokens.fontSizeBase100, lineHeight: tokens.lineHeightBase100 },
  itemActions: rowActions,
  muted: { color: tokens.colorNeutralForeground3 },
  note: { display: 'block', marginTop: tokens.spacingVerticalL, color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, textWrap: 'pretty' } as GriffelStyle,
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS }
});

function CheckRow(p: { report: ISiteReport; check: CheckId; result: ICheckResult | undefined }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const { result } = p;
  const severity: number | undefined = result ? SEVERITY[result.state] : undefined;
  const penalty: number = severity ? WEIGHTS[p.check] * severity : 0;
  const isIssue: boolean = !!result && (result.state === 'warning' || result.state === 'fail');
  const files = (result?.items ?? []).filter((i) => i.webUrl.startsWith('http'));
  const now: Date = new Date();
  return (
    <li className={styles.check}>
      <div className={styles.checkHead}>
        <span className={styles.icon}>{result ? <CheckStateIcon state={result.state} /> : <Spinner size="extra-tiny" aria-label={s.StatePending} />}</span>
        <span className={styles.checkText}>
          <Text weight="semibold">{checkName(p.check, s)}</Text>
          <Text className={styles.description}>{result ? resultText(result, s, ctx.locale) : s.StatePending}</Text>
          {result?.state === 'error' && result.errorMessage && <Text className={mergeClasses(styles.description, styles.muted)}>{result.errorMessage}</Text>}
        </span>
        {penalty > 0 && (
          <Tooltip content={format(s.PenaltyTooltip, WEIGHTS[p.check])} relationship="description">
            <Text className={styles.penalty} tabIndex={0}>
              {format(s.Penalty, penalty)}
            </Text>
          </Tooltip>
        )}
      </div>
      {isIssue && files.length > 0 && (
        <ul className={mergeClasses(styles.items, styles.indent)} aria-label={format(s.EvidenceLabel, checkName(p.check, s))}>
          {files.map((item) => {
            const age: number | undefined = daysSince(item.modified, now);
            const meta: string[] = [];
            if (item.size !== undefined) {
              meta.push(formatBytes(item.size, ctx.locale));
            }
            if (age !== undefined) {
              meta.push(format(s.ModifiedDaysAgo, age.toLocaleString(ctx.locale)));
            }
            return (
              <li key={item.id} className={styles.item}>
                <span className={styles.itemText}>
                  <Text className={styles.itemName}>{item.name}</Text>
                  {meta.length > 0 && <Text className={styles.itemMeta}>{meta.join(' · ')}</Text>}
                </span>
                <span className={mergeClasses(styles.itemActions, ROW_ACTIONS_CLASS)}>
                  <EvidenceActions report={p.report} result={result as ICheckResult} item={item} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {isIssue && result && (
        <div className={mergeClasses(styles.actions, styles.indent)}>
          <IssueActions report={p.report} result={result} inDetail />
        </div>
      )}
    </li>
  );
}

/** Toolbar, score breakdown by check, evidence and actions for one site. */
export function SiteDetailBody(p: { report: ISiteReport; checks: CheckId[] }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const { report } = p;
  const rechecking: boolean = ctx.rechecking.indexOf(report.site.id) !== -1;
  return (
    <>
      <Link
        className={styles.url}
        href={report.site.webUrl}
        onClick={(e) => {
          e.preventDefault();
          ctx.host.openLink(report.site.webUrl).catch(() => undefined);
        }}
      >
        {report.site.webUrl}
      </Link>
      <div className={styles.toolbar}>
        <Button size="small" icon={<Open16Regular />} onClick={() => ctx.host.openLink(report.site.webUrl).catch(() => undefined)}>
          {s.ActionOpenSite}
        </Button>
        <Button size="small" icon={<Copy16Regular />} onClick={() => ctx.copyLink(report.site.webUrl)}>
          {s.ActionCopyLink}
        </Button>
        <Button size="small" icon={rechecking ? <Spinner size="extra-tiny" /> : <ArrowClockwise16Regular />} disabled={rechecking} onClick={() => ctx.recheck(report.site.id)}>
          {s.ActionRecheck}
        </Button>
        <Button size="small" appearance="subtle" icon={<Sparkle16Regular />} onClick={() => ctx.explain(report)}>
          {s.ActionExplainSite}
        </Button>
      </div>
      <h3 className={styles.sectionTitle}>{s.BreakdownTitle}</h3>
      <ul className={styles.checks}>
        {p.checks.map((check) => (
          <CheckRow key={check} report={report} check={check} result={report.results[check]} />
        ))}
      </ul>
      <Text className={styles.note}>{s.SearchLagNote}</Text>
    </>
  );
}

/** Score ring, title and status for one site. */
export function SiteDetailHeader(p: { report: ISiteReport; size?: number }): React.ReactElement {
  const styles = useStyles();
  const s = useSiteHealth().strings;
  const { report } = p;
  return (
    <span className={styles.head}>
      <ScoreRing score={report.score} status={report.status} size={p.size ?? 48} label={format(s.ScoreLabel, report.score ?? '—', statusLabel(report.status, s))} />
      <span className={styles.headText}>
        <span className={styles.ellipsis}>{report.site.title}</span>
        <StatusPill status={report.complete ? report.status : undefined} size="small" />
      </span>
    </span>
  );
}

/** Side panel with the site detail. */
export function SiteDetail(p: { report: ISiteReport | undefined; checks: CheckId[]; onClose: () => void }): React.ReactElement {
  const s = useSiteHealth().strings;
  const { report } = p;
  return (
    <OverlayDrawer position="end" size="medium" open={!!report} onOpenChange={(_e, data) => !data.open && p.onClose()}>
      {report && (
        <>
          <DrawerHeader>
            <DrawerHeaderTitle action={<Button appearance="subtle" aria-label={s.Close} icon={<Dismiss24Regular />} onClick={p.onClose} />}>
              <SiteDetailHeader report={report} />
            </DrawerHeaderTitle>
          </DrawerHeader>
          <DrawerBody>
            <SiteDetailBody report={report} checks={p.checks} />
          </DrawerBody>
        </>
      )}
    </OverlayDrawer>
  );
}
