import type { CheckId, HealthStatus, ICheckResult, INormalizedProps, ISite } from '../models/types';
import { format, formatBytes } from '../services/format';
import type { IStrings } from './ISiteHealthProps';

export function checkName(check: CheckId, s: IStrings): string {
  switch (check) {
    case 'ownership':
      return s.CheckOwnership;
    case 'externalSharing':
      return s.CheckExternalSharing;
    case 'sensitivityLabel':
      return s.CheckSensitivityLabel;
    case 'inactivity':
      return s.CheckInactivity;
    case 'storage':
      return s.CheckStorage;
    case 'staleContent':
      return s.CheckStaleContent;
    case 'largeFiles':
      return s.CheckLargeFiles;
  }
}

export function statusLabel(status: HealthStatus | undefined, s: IStrings): string {
  return status === 'healthy' ? s.StatusHealthy : status === 'attention' ? s.StatusAttention : status === 'atRisk' ? s.StatusAtRisk : s.StatusPending;
}

export function scopeLabel(props: INormalizedProps, s: IStrings): string {
  return props.scope === 'followed' ? s.ScopeFollowed : props.scope === 'site' ? format(s.ScopeSite, props.site ?? '') : s.ScopeMine;
}

/** Plain-language sentence for a check result. */
export function resultText(r: ICheckResult, s: IStrings, locale: string): string {
  const m: Record<string, number> = r.metrics;
  if (r.state === 'error') {
    return s.ResultError;
  }
  if (r.state === 'notApplicable') {
    return s.ResultNotApplicable;
  }
  const n = (v: number | undefined): string => (v ?? 0).toLocaleString(locale);
  let text: string;
  switch (r.check) {
    case 'ownership':
      text =
        r.state === 'fail'
          ? m.admins
            ? s.OwnershipNoAdmins
            : s.OwnershipNone
          : r.state === 'warning'
            ? format(m.admins ? s.OwnershipOneAdmin : s.OwnershipOne, n(m.minOwners))
            : format(m.admins ? s.OwnershipOkAdmins : s.OwnershipOk, n(m.owners));
      break;
    case 'externalSharing':
      text =
        r.state === 'pass'
          ? s.SharingOk
          : format(m.count === 1 ? s.SharingIssueOne : s.SharingIssue, n(m.count));
      if (r.partial) {
        text += ` ${s.PartialNote}`;
      }
      break;
    case 'sensitivityLabel':
      text = r.state === 'pass' ? format(s.LabelOk, r.items.map((i) => i.name).join(', ')) : s.LabelMissing;
      break;
    case 'inactivity':
      text = format(r.state === 'pass' ? s.InactivityOk : m.noFiles ? s.InactivityIssueNoFiles : s.InactivityIssue, n(m.days));
      break;
    case 'storage':
      text = format(
        r.state === 'pass' ? s.StorageOk : s.StorageIssue,
        (m.percent ?? 0).toLocaleString(locale, { maximumFractionDigits: 1 }),
        formatBytes(m.used ?? 0, locale),
        formatBytes(m.total ?? 0, locale)
      );
      break;
    case 'staleContent':
      text =
        m.total === 0
          ? s.StaleEmpty
          : format(r.state === 'pass' ? s.StaleOk : s.StaleIssue, n(m.count), n(m.total), n(m.percent), n(m.months));
      break;
    case 'largeFiles':
      text = r.state === 'pass' ? s.LargeOk : format(m.count === 1 ? s.LargeIssueOne : s.LargeIssue, n(m.count));
      break;
  }
  return text;
}

/** Short value for table cells: "1", "12", "85%", "120 d". */
export function shortValue(r: ICheckResult | undefined, s: IStrings, locale: string): string {
  if (!r || r.state === 'notApplicable' || r.state === 'error') {
    return '—';
  }
  const m: Record<string, number> = r.metrics;
  switch (r.check) {
    case 'ownership':
      return (m.owners ?? 0).toLocaleString(locale);
    case 'externalSharing':
      return (m.count ?? 0).toLocaleString(locale);
    case 'storage':
      return `${(m.percent ?? 0).toLocaleString(locale, { maximumFractionDigits: 0 })}%`;
    case 'inactivity':
      return format(s.DaysShort, (m.days ?? 0).toLocaleString(locale));
    default:
      return '';
  }
}

export function siteSettingsUrl(site: ISite): string {
  return `${site.webUrl}/_layouts/15/settings.aspx`;
}
export function storageUrl(site: ISite): string {
  return `${site.webUrl}/_layouts/15/storman.aspx`;
}
export function siteContentsUrl(site: ISite): string {
  return `${site.webUrl}/_layouts/15/viewlsts.aspx`;
}
export function sitePermissionsUrl(site: ISite): string {
  return `${site.webUrl}/_layouts/15/user.aspx`;
}
