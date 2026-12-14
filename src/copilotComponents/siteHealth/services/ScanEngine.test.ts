import type { CheckId, ICheckResult, ISite } from '../models/types';
import type { ICheck } from '../checks/types';
import { ActionService } from './ActionService';
import { GraphService } from './GraphService';
import { ScanEngine, mapLabels, mapOwners, runPool } from './ScanEngine';
import { SiteService } from './SiteService';

const site = (id: string): ISite => ({ id, title: id, webUrl: `https://c/sites/${id}`, kind: 'group', groupId: `g-${id}` });
const ok = (check: CheckId): ICheckResult => ({ check, state: 'pass', metrics: {}, items: [] });

function engine(checks: Partial<Record<CheckId, ICheck>>, post?: jest.Mock): ScanEngine {
  const graph = new GraphService(
    { get: jest.fn(() => Promise.resolve({})), post: post ?? jest.fn(() => Promise.resolve({})), delete: jest.fn() },
    { maxRetries: 0 }
  );
  return new ScanEngine({
    graph,
    sites: new SiteService(graph),
    actions: new ActionService(graph),
    sp: undefined,
    checks,
    concurrency: 2
  });
}

describe('runPool', () => {
  it('never runs more than the limit at once', async () => {
    let running = 0;
    let peak = 0;
    const tasks = Array.from({ length: 10 }, () => async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running--;
    });
    await runPool(tasks, 3);
    expect(peak).toBe(3);
  });
  it('stops starting tasks when cancelled', async () => {
    const token = { cancelled: false };
    const done: number[] = [];
    const tasks = Array.from({ length: 5 }, (_, i) => async () => {
      done.push(i);
      token.cancelled = i >= 1;
    });
    await runPool(tasks, 1, token);
    expect(done).toEqual([0, 1]);
  });
});

describe('ScanEngine', () => {
  it('reports each result and turns a thrown check into an error result', async () => {
    const e = engine({
      ownership: { id: 'ownership', run: () => Promise.resolve(ok('ownership')) },
      storage: { id: 'storage', run: () => Promise.reject(new Error('boom')) }
    });
    const seen: string[] = [];
    await e.scan([site('a'), site('b')], ['ownership', 'storage'], (s, r) => seen.push(`${s.id}:${r.check}:${r.state}`));
    expect(seen.sort()).toEqual(['a:ownership:pass', 'a:storage:error', 'b:ownership:pass', 'b:storage:error']);
  });

  it('caches successful results until invalidated, but not errors', async () => {
    const run = jest.fn(() => Promise.resolve(ok('ownership')));
    let fail = true;
    const flaky = jest.fn(() => (fail ? Promise.reject(new Error('x')) : Promise.resolve(ok('storage'))));
    const e = engine({ ownership: { id: 'ownership', run }, storage: { id: 'storage', run: flaky } });
    await e.scan([site('a')], ['ownership', 'storage'], () => undefined);
    fail = false;
    await e.scan([site('a')], ['ownership', 'storage'], () => undefined);
    expect(run).toHaveBeenCalledTimes(1);
    expect(flaky).toHaveBeenCalledTimes(2);
    e.invalidate('a');
    await e.scan([site('a')], ['ownership'], () => undefined);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('loads owners and labels once per site with one $batch', async () => {
    const post = jest.fn((_path: string, _body: { requests: Array<{ url: string }> }) =>
      Promise.resolve({
        responses: [
          { id: 'owners', status: 200, body: { value: [{ id: 'u1', displayName: 'Ana', mail: 'ana@c.com' }] } },
          { id: 'labels', status: 403 }
        ]
      })
    );
    const groupCheck = (id: CheckId): ICheck => ({
      id,
      run: async (ctx) => ({ ...ok(id), metrics: { owners: (await ctx.group()).owners.length } })
    });
    const e = engine({ ownership: groupCheck('ownership'), sensitivityLabel: groupCheck('sensitivityLabel') }, post);
    const results: ICheckResult[] = [];
    await e.scan([site('a')], ['ownership', 'sensitivityLabel'], (_s, r) => results.push(r));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1].requests.map((r) => r.url)).toEqual([
      '/groups/g-a/owners?$select=id,displayName,mail&$top=100',
      '/groups/g-a?$select=assignedLabels'
    ]);
    expect(results.every((r) => r.metrics.owners === 1)).toBe(true);
  });
});

describe('mappers', () => {
  it('keeps user owners only', () => {
    expect(
      mapOwners({ value: [{ id: 'u', displayName: 'Ana', mail: 'a@c.com' }, { id: 'sp', '@odata.type': '#microsoft.graph.servicePrincipal' }] })
    ).toEqual([{ id: 'u', name: 'Ana', webUrl: 'mailto:a@c.com' }]);
  });
  it('reads label names', () => {
    expect(mapLabels({ assignedLabels: [{ labelId: '1', displayName: 'Confidential' }] })).toEqual(['Confidential']);
    expect(mapLabels({ assignedLabels: [] })).toEqual([]);
  });
});
