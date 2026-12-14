import * as React from 'react';
import { Badge, Tooltip, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  CheckmarkCircle16Filled,
  ErrorCircle16Filled,
  QuestionCircle16Regular,
  SubtractCircle16Regular,
  Warning16Filled
} from '@fluentui/react-icons';

import type { CheckState, HealthStatus } from '../models/types';
import type { IPortfolioSummary } from '../checks/scoring';
import { format } from '../services/format';
import { useSiteHealth } from './SiteHealthContext';
import { statusLabel } from './labels';

export function statusColor(status: HealthStatus | undefined): string {
  return status === 'healthy'
    ? tokens.colorStatusSuccessForeground1
    : status === 'attention'
      ? tokens.colorStatusWarningForeground1
      : status === 'atRisk'
        ? tokens.colorStatusDangerForeground1
        : tokens.colorNeutralForeground3;
}

const useStyles = makeStyles({
  ring: { position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // The number's size follows the ring (set inline), so it isn't a token.
  ringValue: { position: 'absolute', fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1, fontVariantNumeric: 'tabular-nums' },
  badge: { whiteSpace: 'nowrap', flexShrink: 0 },
  bar: {
    display: 'flex',
    height: '6px',
    borderRadius: tokens.borderRadiusMedium,
    overflow: 'hidden',
    backgroundColor: tokens.colorNeutralBackground5
  },
  segHealthy: { backgroundColor: tokens.colorStatusSuccessForeground1 },
  segAttention: { backgroundColor: tokens.colorStatusWarningForeground1 },
  segRisk: { backgroundColor: tokens.colorStatusDangerForeground1 },
  segPending: { backgroundColor: tokens.colorNeutralStroke1 },
  stateIcon: { flexShrink: 0, display: 'inline-flex' },
  pass: { color: tokens.colorStatusSuccessForeground1 },
  warning: { color: tokens.colorStatusWarningForeground1 },
  fail: { color: tokens.colorStatusDangerForeground1 },
  muted: { color: tokens.colorNeutralForeground3 }
});

/** Score ring: the arc shows the score, the colour the status; the number is always shown. */
export function ScoreRing(p: { score: number | undefined; status: HealthStatus | undefined; size?: number; label?: string }): React.ReactElement {
  const styles = useStyles();
  const size: number = p.size ?? 40;
  const stroke: number = Math.max(3, Math.round(size / 10));
  const radius: number = (size - stroke) / 2;
  const circumference: number = 2 * Math.PI * radius;
  const value: number = p.score ?? 0;
  return (
    <span className={styles.ring} style={{ width: size, height: size }} role="img" aria-label={p.label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={tokens.colorNeutralStroke2} strokeWidth={stroke} />
        {p.score !== undefined && p.score > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={statusColor(p.status)}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(circumference * value) / 100} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <span className={styles.ringValue} style={{ fontSize: Math.round(size * 0.32) }} aria-hidden="true">
        {p.score === undefined ? '…' : p.score}
      </span>
    </span>
  );
}

/** Status pill: icon + text + colour, never colour alone. */
export function StatusPill(p: { status: HealthStatus | undefined; size?: 'small' | 'medium' }): React.ReactElement {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  const color = p.status === 'healthy' ? 'success' : p.status === 'attention' ? 'warning' : p.status === 'atRisk' ? 'danger' : 'informative';
  const icon: React.ReactElement =
    p.status === 'healthy' ? <CheckmarkCircle16Filled /> : p.status === 'attention' ? <Warning16Filled /> : p.status === 'atRisk' ? <ErrorCircle16Filled /> : <QuestionCircle16Regular />;
  return (
    <Badge appearance="tint" color={color} icon={icon} size={p.size ?? 'medium'} shape="rounded" className={styles.badge}>
      {statusLabel(p.status, strings)}
    </Badge>
  );
}

/** Icon for one check result. */
export function CheckStateIcon(p: { state: CheckState | undefined }): React.ReactElement {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  const [icon, cls, label] =
    p.state === 'pass'
      ? [<CheckmarkCircle16Filled key="i" />, styles.pass, strings.StatePass]
      : p.state === 'warning'
        ? [<Warning16Filled key="i" />, styles.warning, strings.StateWarning]
        : p.state === 'fail'
          ? [<ErrorCircle16Filled key="i" />, styles.fail, strings.StateFail]
          : p.state === 'notApplicable'
            ? [<SubtractCircle16Regular key="i" />, styles.muted, strings.StateNotApplicable]
            : p.state === 'error'
              ? [<QuestionCircle16Regular key="i" />, styles.muted, strings.StateError]
              : [<QuestionCircle16Regular key="i" />, styles.muted, strings.StatePending];
  return (
    <span className={mergeClasses(styles.stateIcon, cls)} role="img" aria-label={label}>
      {icon}
    </span>
  );
}

/** Stacked bar of healthy / attention / at risk / pending sites. */
export function PortfolioBar(p: { summary: IPortfolioSummary }): React.ReactElement {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  const { summary } = p;
  const total: number = Math.max(1, summary.total);
  const segments: Array<[number, string, string]> = [
    [summary.healthy, styles.segHealthy, strings.StatusHealthy],
    [summary.attention, styles.segAttention, strings.StatusAttention],
    [summary.atRisk, styles.segRisk, strings.StatusAtRisk],
    [summary.pending, styles.segPending, strings.StatusPending]
  ];
  return (
    <div className={styles.bar} role="img" aria-label={format(strings.PortfolioBarLabel, summary.healthy, summary.attention, summary.atRisk)}>
      {segments
        .filter(([n]) => n > 0)
        .map(([n, cls, label]) => (
          <Tooltip key={label} content={`${label}: ${n}`} relationship="description">
            <span className={cls} style={{ width: `${(n / total) * 100}%` }} />
          </Tooltip>
        ))}
    </div>
  );
}
