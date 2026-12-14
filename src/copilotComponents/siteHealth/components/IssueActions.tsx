import * as React from 'react';
import { Button, Tooltip } from '@fluentui/react-components';
import {
  ArrowRight16Regular,
  Copy16Regular,
  LinkDismiss16Regular,
  Open16Regular,
  PersonAdd16Regular,
  Sparkle16Regular
} from '@fluentui/react-icons';

import type { ICheckResult, IEvidenceItem, ISiteReport } from '../models/types';
import { useSiteHealth } from './SiteHealthContext';
import { siteSettingsUrl, sitePermissionsUrl, storageUrl } from './labels';

interface IPrimary {
  label: string;
  icon: React.ReactElement;
  run: () => void;
  /** The action only opens the site detail panel. */
  opensDetail?: boolean;
}

/** The one action that best addresses an issue. */
export function usePrimaryAction(report: ISiteReport, result: ICheckResult): IPrimary {
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const site = report.site;
  const open = (url: string): (() => void) => () => {
    ctx.host.openLink(url).catch(() => undefined);
  };
  switch (result.check) {
    case 'ownership':
      return site.kind === 'group'
        ? { label: s.ActionAddOwner, icon: <PersonAdd16Regular />, run: () => ctx.addOwner(report) }
        : { label: s.ActionOpenPermissions, icon: <Open16Regular />, run: open(sitePermissionsUrl(site)) };
    case 'externalSharing':
      return { label: s.ActionReviewSharing, icon: <ArrowRight16Regular />, run: () => ctx.openDetail(site.id), opensDetail: true };
    case 'staleContent':
    case 'largeFiles':
      return { label: s.ActionReviewFiles, icon: <ArrowRight16Regular />, run: () => ctx.openDetail(site.id), opensDetail: true };
    case 'sensitivityLabel':
      return { label: s.ActionOpenSettings, icon: <Open16Regular />, run: open(siteSettingsUrl(site)) };
    case 'storage':
      return { label: s.ActionOpenStorage, icon: <Open16Regular />, run: open(storageUrl(site)) };
    default:
      return { label: s.ActionOpenSite, icon: <Open16Regular />, run: open(site.webUrl) };
  }
}

export function IssueActions(p: { report: ISiteReport; result: ICheckResult; showExplain?: boolean; inDetail?: boolean }): React.ReactElement {
  const ctx = useSiteHealth();
  const primary = usePrimaryAction(p.report, p.result);
  return (
    <>
      {!(p.inDetail && primary.opensDetail) && (
        // In the detail panel the action sits in the flow; in a row it sits in the hover toolbar, which is already a box.
        <Button size="small" appearance={p.inDetail ? 'secondary' : 'subtle'} icon={primary.icon} onClick={primary.run}>
          {primary.label}
        </Button>
      )}
      {p.showExplain !== false && (
        <Tooltip content={ctx.strings.ExplainTooltip} relationship="description">
          <Button size="small" appearance="subtle" icon={<Sparkle16Regular />} onClick={() => ctx.explain(p.report, p.result)}>
            {ctx.strings.ActionExplain}
          </Button>
        </Tooltip>
      )}
    </>
  );
}

/** Actions for one file in the evidence list. */
export function EvidenceActions(p: { report: ISiteReport; result: ICheckResult; item: IEvidenceItem }): React.ReactElement | undefined {
  const ctx = useSiteHealth();
  const s = ctx.strings;
  const { item } = p;
  if (!item.webUrl.startsWith('http')) {
    return undefined;
  }
  return (
    <>
      <Tooltip content={s.ActionOpenFile} relationship="label">
        <Button size="small" appearance="subtle" icon={<Open16Regular />} onClick={() => ctx.host.openLink(item.webUrl).catch(() => undefined)} />
      </Tooltip>
      <Tooltip content={s.ActionCopyLink} relationship="label">
        <Button size="small" appearance="subtle" icon={<Copy16Regular />} onClick={() => ctx.copyLink(item.webUrl)} />
      </Tooltip>
      {p.result.check === 'externalSharing' && item.driveId && item.itemId && (
        <Button size="small" appearance="subtle" icon={<LinkDismiss16Regular />} onClick={() => ctx.stopSharing(p.report, item)}>
          {s.ActionStopSharing}
        </Button>
      )}
    </>
  );
}
