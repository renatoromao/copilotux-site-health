/* eslint-disable @typescript-eslint/no-explicit-any */
import type { IEvidenceItem } from '../models/types';

/**
 * Minimal Graph transport, implemented with MSGraphClientV3 in the component
 * and with mock data in the preview and tests. Errors should carry
 * `statusCode` (MSGraphClientV3 does) and, when available, `headers` with
 * Retry-After.
 */
export interface IGraphTransport {
  get(path: string): Promise<unknown>;
  post(path: string, body: unknown): Promise<unknown>;
  delete(path: string): Promise<unknown>;
}

export type GraphErrorKind = 'forbidden' | 'notFound' | 'throttled' | 'badRequest' | 'network' | 'unknown';

export class GraphError extends Error {
  public readonly kind: GraphErrorKind;
  public readonly status: number | undefined;

  public constructor(kind: GraphErrorKind, message: string, status?: number) {
    super(message);
    // Keep instanceof working when compiled to ES5.
    Object.setPrototypeOf(this, GraphError.prototype);
    this.name = 'GraphError';
    this.kind = kind;
    this.status = status;
  }
}

export interface IRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface IBatchRequest {
  id: string;
  method?: 'GET';
  url: string;
}

export interface IBatchResponse {
  status: number;
  body: any;
}

export interface IDriveSearchOptions {
  size: number;
  sort?: { name: string; isDescending: boolean };
}

export interface IDriveSearchResult {
  total: number;
  items: IEvidenceItem[];
}

const RETRYABLE: number[] = [429, 503, 504];
export const MAX_BATCH: number = 20;
export const SEARCH_FIELDS: string[] = ['id', 'name', 'webUrl', 'size', 'lastModifiedDateTime', 'parentReference'];

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function statusOf(error: any): number | undefined {
  const status: unknown = error?.statusCode ?? error?.status;
  return typeof status === 'number' && status > 0 ? status : undefined;
}

export function retryAfterMs(error: any): number | undefined {
  const headers: any = error?.headers;
  const value: unknown = typeof headers?.get === 'function' ? headers.get('Retry-After') : headers?.['retry-after'] ?? headers?.['Retry-After'];
  const seconds: number = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 30) * 1000 : undefined;
}

export function toGraphError(error: any): GraphError {
  if (error instanceof GraphError) {
    return error;
  }
  const status: number | undefined = statusOf(error);
  const message: string = (typeof error?.message === 'string' && error.message) || String(error);
  let kind: GraphErrorKind = 'unknown';
  if (status === 401 || status === 403) {
    kind = 'forbidden';
  } else if (status === 404) {
    kind = 'notFound';
  } else if (status !== undefined && RETRYABLE.indexOf(status) !== -1) {
    kind = 'throttled';
  } else if (status === 400) {
    kind = 'badRequest';
  } else if (status === undefined && (error?.name === 'TypeError' || /network|fetch/i.test(message))) {
    kind = 'network';
  }
  return new GraphError(kind, message, status);
}

/** Runs the call, retrying with backoff on 429/503/504 (honours Retry-After). */
export async function withRetry<T>(call: () => Promise<T>, options: IRetryOptions = {}): Promise<T> {
  const maxRetries: number = options.maxRetries ?? 3;
  const base: number = options.baseDelayMs ?? 500;
  const sleep: (ms: number) => Promise<void> = options.sleep ?? defaultSleep;
  for (let attempt: number = 0; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      const status: number | undefined = statusOf(error);
      if (attempt >= maxRetries || status === undefined || RETRYABLE.indexOf(status) === -1) {
        throw toGraphError(error);
      }
      await sleep(retryAfterMs(error) ?? base * Math.pow(2, attempt));
    }
  }
}

function str(value: any): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Maps a /search/query driveItem hit to an evidence item. */
export function mapDriveHit(hit: any, index: number): IEvidenceItem | undefined {
  const r: any = hit?.resource ?? {};
  const webUrl: string | undefined = str(r.webUrl);
  if (!webUrl) {
    return undefined;
  }
  return {
    id: str(r.id) ?? str(hit.hitId) ?? `${index}-${webUrl}`,
    name: str(r.name) ?? webUrl.split('/').pop() ?? webUrl,
    webUrl,
    size: typeof r.size === 'number' ? r.size : undefined,
    modified: str(r.lastModifiedDateTime),
    driveId: str(r.parentReference?.driveId),
    itemId: str(r.id)
  };
}

export function mapDriveSearch(raw: any): IDriveSearchResult {
  const container: any = raw?.value?.[0]?.hitsContainers?.[0];
  const hits: any[] = Array.isArray(container?.hits) ? container.hits : [];
  const items: IEvidenceItem[] = hits.map(mapDriveHit).filter((i): i is IEvidenceItem => i !== undefined);
  return { total: typeof container?.total === 'number' ? container.total : items.length, items };
}

/** Microsoft Graph with retry, $batch and driveItem search. */
export class GraphService {
  private readonly _transport: IGraphTransport;
  private readonly _retry: IRetryOptions;

  public constructor(transport: IGraphTransport, retry: IRetryOptions = {}) {
    this._transport = transport;
    this._retry = retry;
  }

  public get<T = any>(path: string): Promise<T> {
    return withRetry(() => this._transport.get(path), this._retry) as Promise<T>;
  }

  public post<T = any>(path: string, body: unknown): Promise<T> {
    return withRetry(() => this._transport.post(path, body), this._retry) as Promise<T>;
  }

  public delete(path: string): Promise<unknown> {
    return withRetry(() => this._transport.delete(path), this._retry);
  }

  /** GET with @odata.nextLink paging, up to maxItems. */
  public async getAll<T = any>(path: string, maxItems: number = 500): Promise<T[]> {
    const out: T[] = [];
    let next: string | undefined = path;
    while (next && out.length < maxItems) {
      const page: any = await this.get(next);
      out.push(...(Array.isArray(page?.value) ? page.value : []));
      const link: string | undefined = str(page?.['@odata.nextLink']);
      next = link ? link.replace(/^https:\/\/graph\.microsoft\.com\/v1\.0/i, '') : undefined;
    }
    return out.slice(0, maxItems);
  }

  /**
   * Sends GET requests in $batch chunks of 20 and returns the responses by id.
   * Throttled responses inside the batch are retried once on their own.
   */
  public async batch(requests: IBatchRequest[]): Promise<Map<string, IBatchResponse>> {
    const out: Map<string, IBatchResponse> = new Map();
    for (let i: number = 0; i < requests.length; i += MAX_BATCH) {
      const chunk: IBatchRequest[] = requests.slice(i, i + MAX_BATCH);
      const raw: any = await this.post('/$batch', {
        requests: chunk.map((r) => ({ id: r.id, method: r.method ?? 'GET', url: r.url }))
      });
      for (const response of Array.isArray(raw?.responses) ? raw.responses : []) {
        if (typeof response?.id === 'string') {
          out.set(response.id, { status: Number(response.status) || 0, body: response.body });
        }
      }
      for (const request of chunk) {
        const response: IBatchResponse | undefined = out.get(request.id);
        if (response && RETRYABLE.indexOf(response.status) !== -1) {
          try {
            out.set(request.id, { status: 200, body: await this.get(request.url) });
          } catch (error) {
            out.set(request.id, { status: statusOf(error) ?? 500, body: undefined });
          }
        }
      }
    }
    return out;
  }

  /** Searches files (not folders) with KQL; returns the total and the top items. */
  public async searchFiles(kql: string, options: IDriveSearchOptions): Promise<IDriveSearchResult> {
    const request: Record<string, unknown> = {
      entityTypes: ['driveItem'],
      query: { queryString: kql },
      from: 0,
      size: Math.max(1, options.size),
      fields: SEARCH_FIELDS
    };
    if (options.sort) {
      request.sortProperties = [options.sort];
    }
    return mapDriveSearch(await this.post('/search/query', { requests: [request] }));
  }
}
