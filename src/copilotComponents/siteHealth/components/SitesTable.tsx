import * as React from 'react';
import {
  Link,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableCellLayout,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  makeStyles,
  tokens
} from '@fluentui/react-components';

import type { CheckId, ISiteReport } from '../models/types';
import { siteIssues } from '../checks/scoring';
import { format } from '../services/format';
import { useSiteHealth } from './SiteHealthContext';
import { CheckStateIcon, ScoreRing, StatusPill } from './StatusVisuals';
import { shortValue, statusLabel } from './labels';

type SortKey = 'title' | 'score' | 'owners' | 'guests' | 'storage' | 'activity' | 'issues';

const useStyles = makeStyles({
  wrap: { overflowX: 'auto' },
  // Below this the eight columns stop being readable; the wrapper scrolls instead.
  table: { minWidth: '840px' },
  // The table lays columns out at a fixed width: give the name and the status badge the room they need.
  colSite: { width: '24%' },
  colScore: { width: '112px' },
  colStatus: { width: '148px' },
  num: { fontVariantNumeric: 'tabular-nums' },
  value: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS, whiteSpace: 'nowrap' },
  muted: { color: tokens.colorNeutralForeground3 },
  scoreCell: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS }
});

function metric(r: ISiteReport, check: CheckId, key: string): number | undefined {
  const result = r.results[check];
  return result && (result.state === 'pass' || result.state === 'warning' || result.state === 'fail') ? result.metrics[key] : undefined;
}

function sortValue(r: ISiteReport, key: SortKey): number | string {
  switch (key) {
    case 'title':
      return r.site.title.toLowerCase();
    case 'score':
      return r.score ?? 101;
    case 'owners':
      return metric(r, 'ownership', 'owners') ?? 99;
    case 'guests':
      return -(metric(r, 'externalSharing', 'count') ?? -1);
    case 'storage':
      return -(metric(r, 'storage', 'percent') ?? -1);
    case 'activity':
      return -(metric(r, 'inactivity', 'days') ?? -1);
    case 'issues':
      return -siteIssues(r).length;
  }
}

export function SitesTable(p: { reports: ISiteReport[]; checks: CheckId[] }): React.ReactElement {
  const styles = useStyles();
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const [sort, setSort] = React.useState<{ key: SortKey; asc: boolean }>({ key: 'score', asc: true });

  const rows: ISiteReport[] = React.useMemo(() => {
    const out: ISiteReport[] = [...p.reports];
    out.sort((a, b) => {
      const va = sortValue(a, sort.key);
      const vb = sortValue(b, sort.key);
      const cmp: number = typeof va === 'string' ? va.localeCompare(String(vb)) : va - (vb as number);
      return sort.asc ? cmp : -cmp;
    });
    return out;
  }, [p.reports, sort]);

  const has = (c: CheckId): boolean => p.checks.indexOf(c) !== -1;
  const header = (key: SortKey, label: string, numeric?: boolean, className?: string): React.ReactElement => (
    <TableHeaderCell
      key={key}
      sortDirection={sort.key === key ? (sort.asc ? 'ascending' : 'descending') : undefined}
      onClick={() => setSort((cur) => ({ key, asc: cur.key === key ? !cur.asc : true }))}
      className={className ?? (numeric ? styles.num : undefined)}
    >
      {label}
    </TableHeaderCell>
  );
  const cell = (r: ISiteReport, check: CheckId): React.ReactElement => {
    const result = r.results[check];
    return (
      <TableCell className={styles.num}>
        {result ? (
          <span className={styles.value}>
            {(result.state === 'warning' || result.state === 'fail') && <CheckStateIcon state={result.state} />}
            {shortValue(result, s, ctx.locale)}
          </span>
        ) : (
          <Spinner size="extra-tiny" aria-label={s.StatePending} />
        )}
      </TableCell>
    );
  };

  return (
    <div className={styles.wrap}>
      <Table sortable aria-label={s.SitesTableLabel} className={styles.table} size="small">
        <TableHeader>
          <TableRow>
            {header('title', s.ColumnSite, false, styles.colSite)}
            {header('score', s.ColumnScore, false, styles.colScore)}
            <TableHeaderCell className={styles.colStatus}>{s.ColumnStatus}</TableHeaderCell>
            {has('ownership') && header('owners', s.ColumnOwners, true)}
            {has('externalSharing') && header('guests', s.ColumnGuests, true)}
            {has('storage') && header('storage', s.ColumnStorage, true)}
            {has('inactivity') && header('activity', s.ColumnActivity, true)}
            {header('issues', s.ColumnIssues, true)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.site.id}>
              <TableCell>
                <TableCellLayout truncate>
                  <Link onClick={() => ctx.openDetail(r.site.id)}>{r.site.title}</Link>
                </TableCellLayout>
              </TableCell>
              <TableCell>
                <span className={styles.scoreCell}>
                  <ScoreRing score={r.score} status={r.status} size={28} label={format(s.ScoreLabel, r.score ?? '—', statusLabel(r.status, s))} />
                </span>
              </TableCell>
              <TableCell>
                <StatusPill status={r.complete ? r.status : undefined} size="small" />
              </TableCell>
              {has('ownership') && cell(r, 'ownership')}
              {has('externalSharing') && cell(r, 'externalSharing')}
              {has('storage') && cell(r, 'storage')}
              {has('inactivity') && cell(r, 'inactivity')}
              <TableCell className={styles.num}>
                <Text weight={siteIssues(r).length > 0 ? 'semibold' : 'regular'}>{siteIssues(r).length}</Text>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
