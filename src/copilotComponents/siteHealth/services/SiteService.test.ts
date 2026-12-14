import type { ISite } from '../models/types';
import { GraphService, type IGraphTransport } from './GraphService';
import { SiteService, bestSiteMatch, mapSite, sitePathFromUrl } from './SiteService';
import { SpRestService, mapGroupId, mapSiteAdmins } from './SpRestService';

function graphWith(get: IGraphTransport['get'], post: IGraphTransport['post'] = () => Promise.resolve({})): GraphService {
  return new GraphService({ get, post, delete: () => Promise.resolve(undefined) }, { maxRetries: 0 });
}

const site = (title: string, url: string): ISite => ({ id: url, title, webUrl: url, kind: 'unknown' });

describe('sitePathFromUrl', () => {
  it.each([
    ['https://contoso.sharepoint.com/sites/hr', '/sites/contoso.sharepoint.com:/sites/hr'],
    ['https://contoso.sharepoint.com/sites/hr/', '/sites/contoso.sharepoint.com:/sites/hr'],
    ['https://contoso.sharepoint.com/teams/x/SitePages/Home.aspx?a=1', '/sites/contoso.sharepoint.com:/teams/x'],
    ['https://contoso.sharepoint.com', '/sites/contoso.sharepoint.com']
  ])('%s', (url, expected) => {
    expect(sitePathFromUrl(url)).toBe(expected);
  });
  it('rejects non-https', () => {
    expect(sitePathFromUrl('ftp://x')).toBeUndefined();
  });
});

describe('bestSiteMatch', () => {
  const sites = [site('Marketing Team', 'https://c/sites/mkt-team'), site('Marketing', 'https://c/sites/marketing'), site('HR', 'https://c/sites/hr')];
  it('prefers an exact title', () => expect(bestSiteMatch(sites, 'marketing')?.title).toBe('Marketing'));
  it('matches the URL name', () => expect(bestSiteMatch(sites, 'mkt-team')?.title).toBe('Marketing Team'));
  it('falls back to starts-with, then the first', () => {
    expect(bestSiteMatch(sites, 'H')?.title).toBe('HR');
    expect(bestSiteMatch(sites, 'zzz')?.title).toBe('Marketing Team');
    expect(bestSiteMatch([], 'x')).toBeUndefined();
  });
});

describe('mapSite', () => {
  it('maps a Graph site and trims the URL', () => {
    expect(mapSite({ id: 's1', webUrl: 'https://c/sites/a/', displayName: 'A', lastModifiedDateTime: '2026-01-01' }, 'g1')).toEqual({
      id: 's1',
      title: 'A',
      webUrl: 'https://c/sites/a',
      kind: 'group',
      groupId: 'g1',
      lastModified: '2026-01-01'
    });
  });
  it('rejects incomplete sites', () => expect(mapSite({ id: 'x' })).toBeUndefined());
});

describe('SiteService', () => {
  it('resolves owned Unified groups to sites, skips groups without a site and caps the list', async () => {
    const get = jest.fn(() =>
      Promise.resolve({
        value: [
          { id: 'g3', displayName: 'C', groupTypes: ['Unified'] },
          { id: 'g1', displayName: 'A', groupTypes: ['Unified'] },
          { id: 'sec', displayName: 'Security', groupTypes: [] },
          { id: 'g2', displayName: 'B', groupTypes: ['Unified'] }
        ]
      })
    );
    const post = jest.fn((_p: string, body: { requests: Array<{ id: string }> }) =>
      Promise.resolve({
        responses: body.requests.map((r) =>
          r.id === 'g1' ? { id: r.id, status: 404 } : { id: r.id, status: 200, body: { id: `site-${r.id}`, webUrl: `https://c/sites/${r.id}`, displayName: r.id } }
        )
      })
    );
    const service = new SiteService(graphWith(get, post));
    const out = await service.resolve({ scope: 'mine', checks: [], layout: 'table' }, 1);
    expect(out.sites.map((s) => s.groupId)).toEqual(['g2']);
    expect(out.moreAvailable).toBe(true);
    const all = await service.resolve({ scope: 'mine', checks: [], layout: 'table' }, 25);
    expect(all.sites.map((s) => s.id)).toEqual(['site-g2', 'site-g3']);
    expect(all.moreAvailable).toBe(false);
  });

  it('resolves followed sites with kind unknown', async () => {
    const get = jest.fn(() => Promise.resolve({ value: [{ id: 'a', webUrl: 'https://c/sites/a' }, { id: 'b', webUrl: 'https://c/sites/b' }] }));
    const out = await new SiteService(graphWith(get)).resolve({ scope: 'followed', checks: [], layout: 'table' }, 1);
    expect(out.sites).toHaveLength(1);
    expect(out.sites[0].kind).toBe('unknown');
    expect(out.moreAvailable).toBe(true);
  });

  it('resolves one site by URL', async () => {
    const get = jest.fn(() => Promise.resolve({ id: 'hr', webUrl: 'https://c.sharepoint.com/sites/hr', displayName: 'HR' }));
    const out = await new SiteService(graphWith(get)).resolve({ scope: 'site', site: 'https://c.sharepoint.com/sites/hr', checks: [], layout: 'table' }, 25);
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/^\/sites\/c\.sharepoint\.com:\/sites\/hr\?/));
    expect(out.sites[0].title).toBe('HR');
  });

  it('resolves one site by title and rejects when nothing matches', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce({ value: [{ id: '1', webUrl: 'https://c/sites/mkt2', displayName: 'Marketing 2' }, { id: '2', webUrl: 'https://c/sites/mkt', displayName: 'Marketing' }] })
      .mockResolvedValueOnce({ value: [] });
    const service = new SiteService(graphWith(get));
    const out = await service.resolve({ scope: 'site', site: 'Marketing', checks: [], layout: 'table' }, 25);
    expect(out.sites[0].id).toBe('2');
    expect(get.mock.calls[0][0]).toContain('/sites?search=Marketing');
    await expect(service.resolve({ scope: 'site', site: 'Nope', checks: [], layout: 'table' }, 25)).rejects.toMatchObject({ kind: 'notFound' });
  });

  it('fills in the group through SharePoint REST', async () => {
    const spGet = jest
      .fn()
      .mockResolvedValueOnce({ GroupId: 'g9' })
      .mockResolvedValueOnce({ GroupId: '00000000-0000-0000-0000-000000000000' })
      .mockRejectedValueOnce(new Error('boom'));
    const service = new SiteService(graphWith(jest.fn()), new SpRestService(spGet));
    const s = site('A', 'https://c/sites/a');
    await expect(service.ensureGroup(s)).resolves.toMatchObject({ kind: 'group', groupId: 'g9' });
    expect(spGet).toHaveBeenCalledWith('https://c/sites/a/_api/site?$select=GroupId');
    await expect(service.ensureGroup(s)).resolves.toMatchObject({ kind: 'noGroup' });
    await expect(service.ensureGroup(s)).resolves.toMatchObject({ kind: 'unknown' });
  });
});

describe('SpRestService mappers', () => {
  it('reads GroupId in both OData formats', () => {
    expect(mapGroupId({ d: { GroupId: 'x' } })).toBe('x');
    expect(mapGroupId({})).toBeUndefined();
  });
  it('keeps people admins and drops system accounts', () => {
    expect(
      mapSiteAdmins({
        value: [
          { Title: 'Ana', Email: 'ana@c.com', LoginName: 'i:0#.f|membership|ana@c.com', PrincipalType: 1, IsSiteAdmin: true },
          { Title: 'System', LoginName: 'SHAREPOINT\\system', PrincipalType: 1 },
          { Title: 'Owners group', LoginName: 'c:0o.c|federateddirectoryclaimprovider|x', PrincipalType: 4 }
        ]
      })
    ).toEqual([{ name: 'Ana', email: 'ana@c.com' }]);
  });
});
