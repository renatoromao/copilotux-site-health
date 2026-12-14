import type { CheckId, HealthStatus } from '../models/types';

/**
 * Weights and thresholds in one place, so they can become per-tenant
 * settings later. Weights add up to 100.
 */
export const WEIGHTS: Record<CheckId, number> = {
  ownership: 20,
  externalSharing: 20,
  sensitivityLabel: 15,
  inactivity: 15,
  storage: 10,
  staleContent: 10,
  largeFiles: 10
};

export const THRESHOLDS = {
  /** Fewer owners than this is a warning; zero is a failure. */
  minOwners: 2,
  /** Files viewable by guests: 1+ warning, this many or more fail. */
  externalFilesFail: 10,
  /** Days since the last file change: warning from here… */
  inactiveWarnDays: 60,
  /** …and failure from here. */
  inactiveFailDays: 90,
  /** Percent of the storage quota used. */
  storageWarnPercent: 80,
  storageFailPercent: 90,
  /** A file is stale when untouched for this many months. */
  staleMonths: 24,
  /** Percent of stale files: warning from here, failure from the next. */
  staleWarnPercent: 20,
  staleFailPercent: 50,
  /** Files at or above this size count as large (1 GB). */
  largeFileBytes: 1073741824,
  /** Large files: 1+ warning, this many or more fail. */
  largeFilesFail: 3
};

/** Status boundaries for the 0–100 score. */
export const STATUS_BOUNDS = { healthy: 80, attention: 50 };

export const STATUS_RANK: Record<HealthStatus, number> = { healthy: 0, attention: 1, atRisk: 2 };

/** Sites scanned per run in the MVP; "scan more" raises it by the same step. */
export const SITE_CAP: number = 25;

/** Checks (site × check) running at the same time. */
export const SCAN_CONCURRENCY: number = 6;

/** Evidence items kept per check. */
export const TOP_ITEMS: number = 5;
