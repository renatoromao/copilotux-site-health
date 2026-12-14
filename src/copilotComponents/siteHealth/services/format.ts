/** Small text helpers shared by services and UI. */

/** Replaces {0}, {1}… with the arguments. */
export function format(template: string, ...args: Array<string | number>): string {
  return template.replace(/\{(\d+)\}/g, (match, i) => (args[Number(i)] !== undefined ? String(args[Number(i)]) : match));
}

/** 1536 → "1.5 KB". */
export function formatBytes(bytes: number, locale: string = 'en-US'): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '';
  }
  const units: string[] = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value: number = bytes;
  let unit: number = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits: number = value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toLocaleString(locale, { maximumFractionDigits: digits })} ${units[unit]}`;
}

/** Whole days between an ISO date and now (never negative). */
export function daysSince(iso: string | undefined, now: Date): number | undefined {
  if (!iso) {
    return undefined;
  }
  const time: number = Date.parse(iso);
  if (Number.isNaN(time)) {
    return undefined;
  }
  return Math.max(0, Math.floor((now.getTime() - time) / 86400000));
}

/** yyyy-mm-dd, N months before the date (UTC). */
export function monthsBefore(now: Date, months: number): string {
  const d: Date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

/** Removes characters that could break out of a quoted KQL value. */
export function sanitizeKqlValue(value: string): string {
  return value.replace(/["“”\\]/g, '').replace(/\s+/g, ' ').trim();
}

/** Last path segment of a site URL, decoded: ".../sites/hr" → "hr". */
export function siteNameFromUrl(url: string): string {
  const path: string = url.replace(/^https?:\/\/[^/]+/i, '').replace(/\/+$/, '');
  const last: string = path.split('/').pop() ?? '';
  try {
    return decodeURIComponent(last) || url;
  } catch {
    return last || url;
  }
}
