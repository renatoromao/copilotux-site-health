import { GraphError, GraphService, mapDriveSearch, retryAfterMs, toGraphError, withRetry, type IGraphTransport } from './GraphService';

const noSleep = (): Promise<void> => Promise.resolve();
const httpError = (statusCode: number, headers?: Record<string, string>): Error =>
  Object.assign(new Error(`HTTP ${statusCode}`), { statusCode, headers });

function transport(overrides: Partial<IGraphTransport>): IGraphTransport {
  return {
    get: jest.fn(() => Promise.resolve({})),
    post: jest.fn(() => Promise.resolve({})),
    delete: jest.fn(() => Promise.resolve(undefined)),
    ...overrides
  };
}

describe('withRetry', () => {
  it('retries 429, 503 and 504 and then succeeds', async () => {
    const call = jest
      .fn()
      .mockRejectedValueOnce(httpError(429))
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(504))
      .mockResolvedValue('ok');
    await expect(withRetry(call, { sleep: noSleep })).resolves.toBe('ok');
    expect(call).toHaveBeenCalledTimes(4);
  });

  it('honours Retry-After, capped at 30 s', async () => {
    const sleep = jest.fn(noSleep);
    const call = jest.fn().mockRejectedValueOnce(httpError(429, { 'retry-after': '7' })).mockResolvedValue('ok');
    await withRetry(call, { sleep });
    expect(sleep).toHaveBeenCalledWith(7000);
    expect(retryAfterMs({ headers: { 'retry-after': '120' } })).toBe(30000);
  });

  it('uses exponential backoff without Retry-After', async () => {
    const sleep = jest.fn(noSleep);
    const call = jest.fn().mockRejectedValueOnce(httpError(503)).mockRejectedValueOnce(httpError(503)).mockResolvedValue('ok');
    await withRetry(call, { sleep, baseDelayMs: 100 });
    expect(sleep.mock.calls).toEqual([[100], [200]]);
  });

  it('gives up after maxRetries', async () => {
    const call = jest.fn().mockRejectedValue(httpError(429));
    await expect(withRetry(call, { sleep: noSleep, maxRetries: 2 })).rejects.toMatchObject({ kind: 'throttled', status: 429 });
    expect(call).toHaveBeenCalledTimes(3);
  });

  it('does not retry other errors', async () => {
    const call = jest.fn().mockRejectedValue(httpError(403));
    await expect(withRetry(call, { sleep: noSleep })).rejects.toBeInstanceOf(GraphError);
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe('toGraphError', () => {
  it.each([
    [401, 'forbidden'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [400, 'badRequest'],
    [429, 'throttled'],
    [500, 'unknown']
  ])('%i → %s', (status, kind) => {
    expect(toGraphError(httpError(status)).kind).toBe(kind);
  });
  it('detects network errors', () => {
    expect(toGraphError(new TypeError('Failed to fetch')).kind).toBe('network');
  });
});

describe('GraphService', () => {
  it('follows @odata.nextLink up to maxItems', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce({ value: [1, 2], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/x?$skiptoken=a' })
      .mockResolvedValueOnce({ value: [3, 4] });
    const graph = new GraphService(transport({ get }));
    await expect(graph.getAll('/me/x', 3)).resolves.toEqual([1, 2, 3]);
    expect(get).toHaveBeenLastCalledWith('/me/x?$skiptoken=a');
  });

  it('splits $batch into chunks of 20 and maps responses by id', async () => {
    const post = jest.fn((_path: string, body: { requests: Array<{ id: string }> }) =>
      Promise.resolve({ responses: body.requests.map((r) => ({ id: r.id, status: 200, body: { id: r.id } })) })
    );
    const graph = new GraphService(transport({ post }));
    const requests = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}`, url: `/x/${i}` }));
    const out = await graph.batch(requests);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][1].requests).toHaveLength(20);
    expect(out.get('r24')).toEqual({ status: 200, body: { id: 'r24' } });
  });

  it('retries a throttled batch response on its own', async () => {
    const post = jest.fn(() => Promise.resolve({ responses: [{ id: 'a', status: 429 }] }));
    const get = jest.fn(() => Promise.resolve({ ok: true }));
    const graph = new GraphService(transport({ post, get }));
    const out = await graph.batch([{ id: 'a', url: '/a' }]);
    expect(get).toHaveBeenCalledWith('/a');
    expect(out.get('a')).toEqual({ status: 200, body: { ok: true } });
  });

  it('builds a driveItem search request', async () => {
    const post = jest.fn(() => Promise.resolve({ value: [{ hitsContainers: [{ total: 0, hits: [] }] }] }));
    const graph = new GraphService(transport({ post }));
    await graph.searchFiles('Path:"https://c/sites/a/"', { size: 0, sort: { name: 'LastModifiedTime', isDescending: true } });
    expect(post).toHaveBeenCalledWith('/search/query', {
      requests: [
        expect.objectContaining({
          entityTypes: ['driveItem'],
          query: { queryString: 'Path:"https://c/sites/a/"' },
          size: 1,
          sortProperties: [{ name: 'LastModifiedTime', isDescending: true }]
        })
      ]
    });
  });
});

describe('mapDriveSearch', () => {
  it('maps hits and total', () => {
    const out = mapDriveSearch({
      value: [
        {
          hitsContainers: [
            {
              total: 42,
              hits: [
                {
                  hitId: 'h1',
                  resource: {
                    id: 'i1',
                    name: 'a.pdf',
                    webUrl: 'https://c/a.pdf',
                    size: 10,
                    lastModifiedDateTime: '2020-01-01T00:00:00Z',
                    parentReference: { driveId: 'd1' }
                  }
                },
                { hitId: 'h2', resource: {} }
              ]
            }
          ]
        }
      ]
    });
    expect(out.total).toBe(42);
    expect(out.items).toEqual([
      { id: 'i1', name: 'a.pdf', webUrl: 'https://c/a.pdf', size: 10, modified: '2020-01-01T00:00:00Z', driveId: 'd1', itemId: 'i1' }
    ]);
  });
  it('handles an empty response', () => {
    expect(mapDriveSearch(undefined)).toEqual({ total: 0, items: [] });
  });
});
