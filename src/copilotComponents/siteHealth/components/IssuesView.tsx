import * as React from 'react';
import { Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';

import type { CheckId, IIssue, ISiteReport } from '../models/types';
import { allIssues } from '../checks/scoring';
import { IssueActions } from './IssueActions';
import { useSiteHealth } from './SiteHealthContext';
import { CheckStateIcon } from './StatusVisuals';
import { EmptyState } from './StatusViews';
import { checkName, resultText } from './labels';
import { ROW_ACTIONS_CLASS, count, dividedList, row, rowActions, rowDescription, rowRevealsActions, rowText, rowTitle } from './sharedStyles';

const useStyles = makeStyles({
  // Groups are separated by space, not by lines.
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXL, paddingTop: tokens.spacingVerticalS },
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  groupTitle: {
    display: 'flex',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalS,
    margin: 0,
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold
  },
  count,
  list: dividedList,
  row: { ...row, ...rowRevealsActions, alignItems: 'flex-start' },
  icon: { display: 'inline-flex', paddingTop: tokens.spacingVerticalXXS },
  rowText,
  rowTitle,
  description: rowDescription,
  actions: rowActions
});

/** All issues across sites, grouped by check; groups ordered by their worst issue. */
export function IssuesView(p: { reports: ISiteReport[]; onClearFilter?: () => void }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const issues: IIssue[] = allIssues(p.reports);
  if (issues.length === 0) {
    return (
      <EmptyState
        healthy={!p.onClearFilter}
        title={s.NoIssuesTitle}
        body={p.onClearFilter ? s.NoIssuesFilteredBody : s.NoIssuesBody}
        action={p.onClearFilter ? { label: s.ClearFilter, run: p.onClearFilter } : undefined}
      />
    );
  }
  const groups: Map<CheckId, IIssue[]> = new Map();
  for (const issue of issues) {
    const list: IIssue[] = groups.get(issue.result.check) ?? [];
    list.push(issue);
    groups.set(issue.result.check, list);
  }
  const reportById: Map<string, ISiteReport> = new Map(p.reports.map((r) => [r.site.id, r]));
  // Groups follow their worst issue (issues are already sorted worst first).
  const order: CheckId[] = Array.from(groups.keys());
  return (
    <div className={styles.root}>
      {order.map((check) => {
        const list: IIssue[] = groups.get(check) ?? [];
        const headingId: string = `issues-${check}`;
        return (
          <section key={check} className={styles.group} aria-labelledby={headingId}>
            <h3 id={headingId} className={styles.groupTitle}>
              {checkName(check, s)}
              <span className={styles.count}>{list.length}</span>
            </h3>
            <ul className={styles.list}>
              {list.map((issue) => {
                const report: ISiteReport | undefined = reportById.get(issue.site.id);
                return (
                  <li key={`${issue.site.id}-${check}`} className={styles.row}>
                    <span className={styles.icon}>
                      <CheckStateIcon state={issue.result.state} />
                    </span>
                    <span className={styles.rowText}>
                      <button type="button" className={styles.rowTitle} onClick={() => ctx.openDetail(issue.site.id)}>
                        {issue.site.title}
                      </button>
                      <Text className={styles.description}>{resultText(issue.result, s, ctx.locale)}</Text>
                    </span>
                    {report && (
                      <span className={mergeClasses(styles.actions, ROW_ACTIONS_CLASS)}>
                        <IssueActions report={report} result={issue.result} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
