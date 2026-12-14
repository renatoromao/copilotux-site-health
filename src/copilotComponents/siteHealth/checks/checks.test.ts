import type { ISite } from '../models/types';
import { ActionService } from '../services/ActionService';
import { GraphError, GraphService } from '../services/GraphService';
import { evaluateExternalSharing, externalSharingCheck } from './externalSharing';
import { evaluateInactivity } from './inactivity';
import { evaluateLargeFiles } from './largeFiles';
import { evaluateOwnership, ownershipCheck } from './ownership';
import { evaluateLabel, sensitivityLabelCheck } from './sensitivityLabel';
import { evaluateStaleContent, staleContentCheck } from './staleContent';
import { evaluateStorage } from './storage';
import { siteScope, type ICheckContext } from './types';

const NOW: Date = new Date('2026-12-13T12:00:00Z');
const daysAgo = (d: number): string => new Date(NOW.getTime() - d * 86400000).toISOString();
const person = (n: number): Array<{ id: string; name: string; webUrl: string }> => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: `User ${i}`, webUrl: '' }));
const file = (name: string, extra: Record<string, unknown> = {}): { id: string; name: string; webUrl: string } => ({ id: name, name, webUrl: `https://c/sites/a/${name}`, ...extra });

const SITE: ISite = { id: 's1', title: 'A', webUrl: 'https://c/sites/a', kind: 'group', groupId: 'g1' };

function ctx(overrides: Partial<ICheckContext> = {}, graph?: Partial<GraphService>): ICheckContext {
  const g = (graph ?? {}) as GraphService;
  return {
    site: SITE,
    graph: g,
    sp: undefined,
    actions: new ActionService(g),
    now: NOW,
    group: () => Promise.resolve({ owners: person(2), labels: ['General'] }),
    ...overrides
  };
}

describe('siteScope', () => {
  it('scopes to files under the site with a trailing slash', () => {
    expect(siteScope({ ...SITE, webUrl: 'https://c/sites/a"b/' })).toBe('Path:"https://c/sites/ab/" AND IsDocument:true');
  });
});

describe('ownership', () => {
  it.each([
    [0, 'fail'],
    [1, 'warning'],
    [2, 'pass'],
    [5, 'pass']
  ])('%i owners → %s', (n, state) => {
    expect(evaluateOwnership(person(n), 'group').state).toBe(state);
  });
  it('keeps at most 5 owners as evidence', () => {
    expect(evaluateOwnership(person(8), 'group').items).toHaveLength(5);
  });
  it('uses site admins when the site has no group', async () => {
    const sp = { getSiteAdmins: jest.fn(() => Promise.resolve([{ name: 'Ana', email: 'ana@c.com' }])) };
    const r = await ownershipCheck.run(ctx({ site: { ...SITE, kind: 'noGroup', groupId: undefined }, sp: sp as never }));
    expect(r).toMatchObject({ state: 'warning', metrics: { owners: 1, admins: 1 } });
  });
  it('is N/A without a group or SharePoint REST', async () => {
    const r = await ownershipCheck.run(ctx({ site: { ...SITE, kind: 'noGroup' } }));
    expect(r.state).toBe('notApplicable');
  });
  it('reports an error when owners could not be read', async () => {
    const r = await ownershipCheck.run(ctx({ group: () => Promise.resolve({ owners: [], labels: [], ownersError: 'Access denied' }) }));
    expect(r).toMatchObject({ state: 'error', errorMessage: 'Access denied' });
  });
});

describe('sensitivityLabel', () => {
  it('passes with a label, fails without', () => {
    expect(evaluateLabel(['Confidential']).state).toBe('pass');
    expect(evaluateLabel([]).state).toBe('fail');
  });
  it('is N/A for sites without a group', async () => {
    expect((await sensitivityLabelCheck.run(ctx({ site: { ...SITE, kind: 'noGroup' } }))).state).toBe('notApplicable');
    expect((await sensitivityLabelCheck.run(ctx({ site: { ...SITE, kind: 'unknown' } }))).state).toBe('error');
  });
});

describe('externalSharing', () => {
  it.each([
    [0, 'pass'],
    [1, 'warning'],
    [9, 'warning'],
    [10, 'fail']
  ])('%i files → %s', (n, state) => {
    expect(evaluateExternalSharing(n, []).state).toBe(state);
  });
  it('searches ViewableByExternalUsers in the site', async () => {
    const searchFiles = jest.fn(() => Promise.resolve({ total: 3, items: [file('a.docx')] }));
    const r = await externalSharingCheck.run(ctx({}, { searchFiles } as never));
    expect(searchFiles).toHaveBeenCalledWith('Path:"https://c/sites/a/" AND IsDocument:true AND ViewableByExternalUsers:true', { size: 5 });
    expect(r).toMatchObject({ state: 'warning', metrics: { count: 3 } });
  });
  it('falls back to permissions on recent files and marks the result partial', async () => {
    const searchFiles = jest
      .fn()
      .mockRejectedValueOnce(new GraphError('badRequest', 'bad property', 400))
      .mockResolvedValueOnce({ total: 2, items: [file('a.docx', { driveId: 'd', itemId: '1' }), file('b.docx', { driveId: 'd', itemId: '2' })] });
    const get = jest.fn((path: string) =>
      Promise.resolve(path.indexOf('/items/1/') !== -1 ? { value: [{ id: 'p', roles: ['read'], link: { scope: 'anonymous' } }] } : { value: [] })
    );
    const r = await externalSharingCheck.run(ctx({}, { searchFiles, get } as never));
    expect(r).toMatchObject({ state: 'warning', partial: true, metrics: { count: 1 } });
    expect(r.items.map((i) => i.name)).toEqual(['a.docx']);
  });
});

describe('inactivity', () => {
  it.each([
    [10, 'pass'],
    [60, 'warning'],
    [89, 'warning'],
    [90, 'fail'],
    [400, 'fail']
  ])('%i days → %s', (d, state) => {
    expect(evaluateInactivity(file('x', { modified: daysAgo(d) }), undefined, NOW).state).toBe(state);
  });
  it('falls back to the site last change when there are no files', () => {
    expect(evaluateInactivity(undefined, daysAgo(100), NOW)).toMatchObject({ state: 'fail', metrics: { days: 100, noFiles: 1 } });
  });
  it('is N/A with no date at all', () => {
    expect(evaluateInactivity(undefined, undefined, NOW).state).toBe('notApplicable');
  });
});

describe('storage', () => {
  it.each([
    [50, 'pass'],
    [80, 'warning'],
    [89.9, 'warning'],
    [90, 'fail']
  ])('%d%% → %s', (p, state) => {
    expect(evaluateStorage({ used: p * 10, total: 1000 }).state).toBe(state);
  });
  it('rounds the percent to one decimal', () => {
    expect(evaluateStorage({ used: 1, total: 3 }).metrics.percent).toBe(33.3);
  });
  it('is N/A without a quota', () => {
    expect(evaluateStorage(undefined).state).toBe('notApplicable');
    expect(evaluateStorage({ used: 1, total: 0 }).state).toBe('notApplicable');
  });
});

describe('staleContent', () => {
  it.each([
    [0, 100, 'pass'],
    [19, 100, 'pass'],
    [20, 100, 'warning'],
    [50, 100, 'fail']
  ])('%i of %i → %s', (stale, total, state) => {
    expect(evaluateStaleContent(stale, total, []).state).toBe(state);
  });
  it('passes an empty site', () => {
    expect(evaluateStaleContent(0, 0, [])).toMatchObject({ state: 'pass', metrics: { total: 0 } });
  });
  it('queries files older than 24 months', async () => {
    const searchFiles = jest.fn(() => Promise.resolve({ total: 10, items: [] }));
    await staleContentCheck.run(ctx({}, { searchFiles } as never));
    expect(searchFiles).toHaveBeenCalledWith(expect.stringContaining('LastModifiedTime<2024-12-13'), expect.anything());
  });
});

describe('largeFiles', () => {
  it.each([
    [0, 'pass'],
    [1, 'warning'],
    [3, 'fail']
  ])('%i files → %s', (n, state) => {
    expect(evaluateLargeFiles(n, []).state).toBe(state);
  });
  it('sorts evidence by size, largest first', () => {
    const r = evaluateLargeFiles(2, [file('a', { size: 1 }), file('b', { size: 5 })]);
    expect(r.items.map((i) => i.name)).toEqual(['b', 'a']);
    expect(r.metrics.topBytes).toBe(6);
  });
});
