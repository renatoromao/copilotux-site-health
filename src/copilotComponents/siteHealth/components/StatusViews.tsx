import * as React from 'react';
import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  ProgressBar,
  Skeleton,
  SkeletonItem,
  Text,
  makeStyles,
  tokens,
  type GriffelStyle
} from '@fluentui/react-components';
import { CheckmarkCircle32Regular, Search32Regular } from '@fluentui/react-icons';

import type { GraphError } from '../services/GraphService';
import { format } from '../services/format';
import { useSiteHealth } from './SiteHealthContext';
import { dividedList, row, rowText } from './sharedStyles';

const useStyles = makeStyles({
  list: dividedList,
  // Same box as a loaded row, so nothing moves when the data arrives.
  skeletonRow: { ...row, ':hover': {} },
  skeletonText: { ...rowText, gap: tokens.spacingVerticalXS },
  progress: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  progressText: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200, fontVariantNumeric: 'tabular-nums' },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalXXL} ${tokens.spacingHorizontalL}`
  },
  emptyIcon: { color: tokens.colorNeutralForeground3, marginBottom: tokens.spacingVerticalXS },
  emptyTitle: { fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400, fontWeight: tokens.fontWeightSemibold, textWrap: 'balance' } as GriffelStyle,
  emptyBody: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase300, lineHeight: tokens.lineHeightBase300, maxWidth: '44ch', textWrap: 'pretty' } as GriffelStyle,
  emptyAction: { marginTop: tokens.spacingVerticalS }
});

/** Mirrors a list row: score ring, title, one meta line and the status badge. */
export function SitesSkeleton(p: { rows?: number; ringSize?: number }): React.ReactElement {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  return (
    <Skeleton aria-label={strings.Loading} className={styles.list}>
      {Array.from({ length: p.rows ?? 3 }, (_, i) => (
        <div key={i} className={styles.skeletonRow}>
          <SkeletonItem shape="circle" size={p.ringSize === 28 ? 28 : 36} />
          <div className={styles.skeletonText}>
            <SkeletonItem size={16} style={{ width: `${40 + ((i * 17) % 25)}%` }} />
            <SkeletonItem size={12} style={{ width: `${60 + ((i * 11) % 25)}%` }} />
          </div>
          <SkeletonItem size={20} style={{ width: '72px', flexShrink: 0 }} />
        </div>
      ))}
    </Skeleton>
  );
}

/** Thin progress bar plus a polite live region announcing how far the scan is. */
export function ScanProgress(p: { done: number; total: number; sites: number }): React.ReactElement | undefined {
  const styles = useStyles();
  const { strings } = useSiteHealth();
  if (p.total === 0 || p.done >= p.total) {
    return undefined;
  }
  return (
    <div className={styles.progress}>
      <ProgressBar value={p.done / p.total} thickness="medium" aria-label={strings.ScanProgressLabel} />
      <Text className={styles.progressText} aria-live="polite">
        {format(strings.ScanProgress, p.done, p.total, p.sites)}
      </Text>
    </div>
  );
}

/** Muted icon, short title, one-line hint and, when there is one, the next action. */
export function EmptyState(p: { title: string; body?: string; healthy?: boolean; action?: { label: string; run: () => void } }): React.ReactElement {
  const styles = useStyles();
  const Icon = p.healthy ? CheckmarkCircle32Regular : Search32Regular;
  return (
    <div className={styles.empty} role="status">
      <Icon className={styles.emptyIcon} aria-hidden="true" />
      <Text className={styles.emptyTitle}>{p.title}</Text>
      {p.body && <Text className={styles.emptyBody}>{p.body}</Text>}
      {p.action && (
        <Button className={styles.emptyAction} onClick={p.action.run}>
          {p.action.label}
        </Button>
      )}
    </div>
  );
}

export function errorMessage(error: GraphError | undefined, site: string | undefined, s: ISiteHealthCopilotComponentStrings): string {
  switch (error?.kind) {
    case 'notFound':
      return site ? format(s.ErrorSiteNotFound, site) : s.ErrorGeneric;
    case 'forbidden':
      return s.ErrorForbidden;
    case 'throttled':
      return s.ErrorThrottled;
    case 'network':
      return s.ErrorNetwork;
    default:
      return s.ErrorGeneric;
  }
}

export function ErrorState(p: { error: GraphError | undefined; site?: string; onRetry: () => void }): React.ReactElement {
  const { strings } = useSiteHealth();
  return (
    <MessageBar intent="error" layout="multiline">
      <MessageBarBody>
        <MessageBarTitle>{strings.ErrorTitle}</MessageBarTitle>
        {errorMessage(p.error, p.site, strings)}
      </MessageBarBody>
      <MessageBarActions>
        <Button onClick={p.onRetry}>{strings.TryAgain}</Button>
      </MessageBarActions>
    </MessageBar>
  );
}
