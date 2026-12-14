import { CHECK_IDS, type CheckId, type HealthStatus, type INormalizedProps, type Layout, type Scope } from '../models/types';

const SCOPES: Scope[] = ['mine', 'followed', 'site'];
const STATUSES: HealthStatus[] = ['healthy', 'attention', 'atRisk'];
const LAYOUTS: Layout[] = ['table', 'cards'];

/** Lenient aliases the model sometimes sends. */
const CHECK_ALIASES: Record<string, CheckId> = {
  owners: 'ownership',
  owner: 'ownership',
  sharing: 'externalSharing',
  externalsharing: 'externalSharing',
  guests: 'externalSharing',
  guestsharing: 'externalSharing',
  label: 'sensitivityLabel',
  labels: 'sensitivityLabel',
  sensitivitylabel: 'sensitivityLabel',
  activity: 'inactivity',
  inactive: 'inactivity',
  quota: 'storage',
  stale: 'staleContent',
  stalecontent: 'staleContent',
  oldfiles: 'staleContent',
  large: 'largeFiles',
  largefiles: 'largeFiles'
};

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const v: string = value.trim().toLowerCase();
  return allowed.find((a) => a.toLowerCase() === v);
}

/** Strips quotes and control characters; empty → undefined. */
export function cleanText(value: unknown, maxLength: number = 300): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  // eslint-disable-next-line no-control-regex
  const text: string = value.replace(/[\u0000-\u001f"“”'‘’`\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return text.length > 0 ? text : undefined;
}

export function normalizeChecks(value: unknown): CheckId[] {
  const raw: unknown[] = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const wanted: Set<CheckId> = new Set();
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const key: string = item.trim();
    const exact: CheckId | undefined = pick(key, CHECK_IDS);
    const alias: CheckId | undefined = CHECK_ALIASES[key.toLowerCase().replace(/[\s_-]/g, '')];
    const id: CheckId | undefined = exact ?? alias;
    if (id) {
      wanted.add(id);
    }
  }
  // Keep registry order; empty or all-unknown means "all checks".
  const list: CheckId[] = CHECK_IDS.filter((id) => wanted.has(id));
  return list.length > 0 ? list : [...CHECK_IDS];
}

/**
 * Re-validates the tool arguments: unknown checks are dropped, scope falls
 * back to "mine", a "site" scope without a site becomes "mine", and quotes are
 * stripped from the site before it goes anywhere near KQL or a URL.
 */
export function normalizeProps(raw: unknown): INormalizedProps {
  const input: Record<string, unknown> = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  let scope: Scope = pick(input.scope, SCOPES) ?? 'mine';
  const site: string | undefined = cleanText(input.site);
  if (site && !pick(input.scope, SCOPES)) {
    // A site without a scope clearly means that site.
    scope = 'site';
  }
  if (scope === 'site' && !site) {
    scope = 'mine';
  }
  const minStatus: HealthStatus | undefined = pick(input.minStatus, STATUSES);
  return {
    scope,
    ...(scope === 'site' ? { site } : {}),
    checks: normalizeChecks(input.checks),
    ...(minStatus && minStatus !== 'healthy' ? { minStatus } : {}),
    layout: pick(input.layout, LAYOUTS) ?? 'table'
  };
}
