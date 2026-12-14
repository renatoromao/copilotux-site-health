/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * In-memory Microsoft 365 for the local preview: 10 sites with planted issues
 * (one owner, guest-shared files, old files, large files, no label, nearly
 * full storage, an inactive site and a communication site without a group).
 * Writes (add owner, stop sharing) change the data, so a re-check shows them.
 */
import type { IGraphTransport } from '../src/copilotComponents/siteHealth/services/GraphService';
import type { SpGet } from '../src/copilotComponents/siteHealth/services/SpRestService';

const TENANT: string = 'https://contoso.sharepoint.com';
const GB: number = 1073741824;

interface IFile { id: string; name: string; daysAgo: number; size: number; perms: any[] }
interface IMockSite {
  key: string;
  title: string;
  groupId?: string;
  owners: string[];
  members: string[];
  label?: string;
  usedGb: number;
  totalGb: number;
  files: IFile[];
  followed?: boolean;
  owned?: boolean;
}

const PEOPLE: Record<string, { name: string; mail: string }> = {
  ana: { name: 'Ana Silva', mail: 'ana.silva@contoso.com' },
  marco: { name: 'Marco Rossi', mail: 'marco.rossi@contoso.com' },
  joana: { name: 'Joana Costa', mail: 'joana.costa@contoso.com' },
  peter: { name: 'Peter Novak', mail: 'peter.novak@contoso.com' },
  lena: { name: 'Lena Fischer', mail: 'lena.fischer@contoso.com' },
  rui: { name: 'Rui Almeida', mail: 'rui.almeida@contoso.com' },
  carla: { name: 'Carla Mendes', mail: 'carla.mendes@contoso.com' },
  sofia: { name: 'Sofia Martins', mail: 'sofia.martins@contoso.com' }
};

const anon = (id: string): any => ({ id, roles: ['read'], link: { scope: 'anonymous', type: 'view', webUrl: `${TENANT}/:w:/g/${id}` } });
const guestLink = (id: string, email: string): any => ({
  id,
  roles: ['write'],
  link: { scope: 'users', type: 'edit', webUrl: `${TENANT}/:x:/g/${id}` },
  grantedToIdentitiesV2: [{ siteUser: { email, displayName: email, loginName: `i:0#.f|membership|${email.replace('@', '_')}#ext#@contoso.onmicrosoft.com` } }]
});
const guest = (id: string, name: string, email: string): any => ({ id, roles: ['read'], grantedToV2: { user: { displayName: name, email, userType: 'Guest' } } });

let fileSeq: number = 0;
function files(spec: Array<[string, number, number?, any[]?]>): IFile[] {
  return spec.map(([name, daysAgo, size, perms]) => ({ id: `f${++fileSeq}`, name, daysAgo, size: size ?? 250000 + (fileSeq % 7) * 120000, perms: perms ?? [] }));
}
function bulk(prefix: string, count: number, daysAgo: number, ext: string = 'docx'): Array<[string, number]> {
  return Array.from({ length: count }, (_, i) => [`${prefix} ${String(i + 1).padStart(2, '0')}.${ext}`, daysAgo + i * 3] as [string, number]);
}

function initialSites(): IMockSite[] {
  fileSeq = 0;
  return [
    {
      key: 'marketing', title: 'Marketing', groupId: 'g-marketing', owners: ['ana'], members: ['marco', 'rui', 'carla'], usedGb: 22, totalGb: 25, owned: true, followed: true,
      files: files([
        ['Brand Guidelines.pdf', 30, 4_200_000, [anon('p1')]],
        ['Campaign Plan 2027.pptx', 4, 9_800_000, [guestLink('p2', 'alex@fabrikam.com')]],
        ['Agency Brief.docx', 12, 800_000, [guest('p3', 'Jordan Lee', 'jordan@adatum.com')]],
        ['Launch Video Master.mp4', 40, 3.4 * GB],
        ['Photo Shoot Raw.zip', 60, 1.8 * GB],
        ['Press Kit.zip', 90, 1.2 * GB, [anon('p4')]],
        ...bulk('Social Post Draft', 6, 20),
        ...bulk('Old Campaign', 8, 800)
      ])
    },
    {
      key: 'projects', title: 'Projects', groupId: 'g-projects', owners: ['marco', 'joana'], members: ['peter', 'lena'], usedGb: 9, totalGb: 25, owned: true,
      files: files([...bulk('Project Charter', 4, 2), ...bulk('Archive Status Report', 14, 760), ['Design Model.dwg', 300, 1.1 * GB]])
    },
    {
      key: 'finance', title: 'Finance', groupId: 'g-finance', owners: ['joana', 'peter', 'lena'], members: ['ana'], label: 'Confidential', usedGb: 6, totalGb: 25, owned: true,
      files: files([...bulk('Budget 2027', 5, 1, 'xlsx'), ...bulk('Close Checklist', 3, 15)])
    },
    {
      key: 'hr', title: 'HR', groupId: 'g-hr', owners: ['sofia', 'ana'], members: ['carla'], label: 'Confidential', usedGb: 3, totalGb: 25, owned: true, followed: true,
      files: files([['Onboarding Checklist.docx', 0], ['Vacation Policy.pdf', 200], ['Benefits Guide.pdf', 45, 2_000_000, [guestLink('p5', 'broker@contoso-benefits.com')]]])
    },
    {
      key: 'sales', title: 'Sales', groupId: 'g-sales', owners: ['carla'], members: ['marco', 'rui'], usedGb: 12, totalGb: 25, owned: true,
      files: files([
        ['Q4 Sales Kickoff.pptx', 2],
        ['Pricing 2027.xlsx', 6, 600_000, [guestLink('p6', 'partner@northwind.com')]],
        ['Customer List.xlsx', 8, 1_400_000, [anon('p7')]],
        ['Deal Desk Notes.docx', 9, 300_000, [guest('p8', 'Sam Reed', 'sam@northwind.com')]],
        ...bulk('Proposal', 10, 3).map(([n, d], i) => [n, d, undefined, i < 8 ? [anon(`ps${i}`)] : []] as [string, number, number?, any[]?]),
        ...bulk('Legacy Deck', 4, 900, 'pptx')
      ])
    },
    {
      key: 'events-2023', title: 'Events 2023', groupId: 'g-events', owners: [], members: ['rui'], usedGb: 2, totalGb: 25, owned: true,
      files: files([...bulk('Event Run Sheet', 6, 420), ...bulk('Venue Contract', 3, 760, 'pdf')])
    },
    {
      key: 'design-assets', title: 'Design Assets', groupId: 'g-design', owners: ['rui', 'ana'], members: ['carla'], label: 'General', usedGb: 24.1, totalGb: 25, owned: true,
      files: files([...bulk('Icon Set', 3, 10, 'zip'), ['Master Footage.mov', 25, 6 * GB], ['Renders.zip', 50, 2.5 * GB], ['Brand Fonts.zip', 70, 1.1 * GB]])
    },
    {
      key: 'it-helpdesk', title: 'IT Helpdesk', groupId: 'g-it', owners: ['peter', 'lena'], members: ['marco', 'ana', 'joana'], label: 'General', usedGb: 4, totalGb: 25, owned: true,
      files: files([...bulk('How-to', 6, 5)])
    },
    {
      key: 'legal', title: 'Legal', groupId: 'g-legal', owners: ['peter', 'joana'], members: [], label: 'Highly Confidential', usedGb: 5, totalGb: 25, owned: true,
      files: files([['Supplier Contract Template.docx', 30], ['NDA Template.docx', 70]])
    },
    {
      key: 'intranet', title: 'Contoso Intranet', owners: ['lena'], members: [], usedGb: 7, totalGb: 25, followed: true,
      files: files([['Company News.aspx', 3], ['Holiday Calendar.pdf', 40], ...bulk('Old Announcement', 5, 820, 'pdf')])
    }
  ];
}

let SITES: IMockSite[] = initialSites();
export function resetMockData(): void {
  SITES = initialSites();
}

export interface IMockOptions {
  fail?: 'forbidden' | 'throttled';
  /** Average latency per call, ms. */
  latency?: number;
}

const siteUrl = (s: IMockSite): string => `${TENANT}/sites/${s.key}`;
const siteId = (s: IMockSite): string => `contoso.sharepoint.com,${s.key}-id,${s.key}-web`;
const iso = (daysAgo: number): string => new Date(Date.now() - daysAgo * 86400000).toISOString();
const siteJson = (s: IMockSite): any => ({ id: siteId(s), webUrl: siteUrl(s), displayName: s.title, name: s.key, lastModifiedDateTime: iso(Math.min(...s.files.map((f) => f.daysAgo), 999)) });
const httpError = (statusCode: number, message: string, headers?: Record<string, string>): Error => Object.assign(new Error(message), { statusCode, headers });

function bySiteId(id: string): IMockSite | undefined {
  return SITES.find((s) => siteId(s) === decodeURIComponent(id));
}
function byGroup(id: string): IMockSite | undefined {
  return SITES.find((s) => s.groupId === decodeURIComponent(id));
}
function person(key: string): any {
  return { '@odata.type': '#microsoft.graph.user', id: key, displayName: PEOPLE[key].name, mail: PEOPLE[key].mail };
}

function search(body: any): any {
  const req: any = body.requests[0];
  const q: string = req.query.queryString;
  const path: string | undefined = /Path:"([^"]+)"/.exec(q)?.[1];
  const site: IMockSite | undefined = SITES.find((s) => path && path.startsWith(siteUrl(s) + '/'));
  let list: IFile[] = site ? [...site.files] : [];
  if (/ViewableByExternalUsers:true/.test(q)) list = list.filter((f) => f.perms.length > 0);
  const before: string | undefined = /LastModifiedTime<(\d{4}-\d{2}-\d{2})/.exec(q)?.[1];
  if (before) list = list.filter((f) => iso(f.daysAgo) < before);
  const minSize: string | undefined = /Size>=(\d+)/.exec(q)?.[1];
  if (minSize) list = list.filter((f) => f.size >= Number(minSize));
  const sort: any = req.sortProperties?.[0];
  if (sort?.name === 'LastModifiedTime') list.sort((a, b) => (sort.isDescending ? a.daysAgo - b.daysAgo : b.daysAgo - a.daysAgo));
  const hits: any[] = list.slice(0, req.size).map((f) => ({
    hitId: f.id,
    resource: { id: f.id, name: f.name, webUrl: `${siteUrl(site as IMockSite)}/Shared Documents/${f.name}`, size: f.size, lastModifiedDateTime: iso(f.daysAgo), parentReference: { driveId: `d-${site?.key}` } }
  }));
  return { value: [{ hitsContainers: [{ total: list.length, moreResultsAvailable: list.length > hits.length, hits }] }] };
}

function get(path: string): any {
  const [p, query = ''] = path.split('?');
  let m: RegExpExecArray | null;
  if (p === '/me/ownedObjects/microsoft.graph.group') {
    return { value: SITES.filter((s) => s.owned && s.groupId).map((s) => ({ id: s.groupId, displayName: s.title, groupTypes: ['Unified'] })) };
  }
  if (p === '/me/followedSites') return { value: SITES.filter((s) => s.followed).map(siteJson) };
  if (p === '/sites' && /search=/.test(query)) {
    const term: string = decodeURIComponent(/search=([^&]*)/.exec(query)?.[1] ?? '').toLowerCase();
    return { value: SITES.filter((s) => s.title.toLowerCase().includes(term) || s.key.includes(term)).map(siteJson) };
  }
  if ((m = /^\/sites\/contoso\.sharepoint\.com:\/sites\/([^/]+)$/.exec(p))) {
    const s: IMockSite | undefined = SITES.find((x) => x.key === m![1].toLowerCase());
    if (!s) throw httpError(404, 'itemNotFound');
    return siteJson(s);
  }
  if ((m = /^\/groups\/([^/]+)\/sites\/root$/.exec(p))) {
    const s: IMockSite | undefined = byGroup(m[1]);
    if (!s) throw httpError(404, 'Group has no site');
    return siteJson(s);
  }
  if ((m = /^\/groups\/([^/]+)\/owners$/.exec(p))) return { value: (byGroup(m[1])?.owners ?? []).map(person) };
  if ((m = /^\/groups\/([^/]+)\/members$/.exec(p))) {
    const s: IMockSite | undefined = byGroup(m[1]);
    return { value: s ? [...s.owners, ...s.members].map(person) : [] };
  }
  if ((m = /^\/groups\/([^/]+)$/.exec(p))) {
    const s: IMockSite | undefined = byGroup(m[1]);
    return { id: m[1], assignedLabels: s?.label ? [{ labelId: 'l1', displayName: s.label }] : [] };
  }
  if ((m = /^\/sites\/([^/]+)\/drive$/.exec(p))) {
    const s: IMockSite | undefined = bySiteId(m[1]);
    return { quota: s ? { used: s.usedGb * GB, total: s.totalGb * GB, remaining: (s.totalGb - s.usedGb) * GB } : undefined };
  }
  if ((m = /^\/drives\/d-([^/]+)\/items\/([^/]+)\/permissions$/.exec(p))) {
    const f: IFile | undefined = SITES.find((s) => s.key === m![1])?.files.find((x) => x.id === m![2]);
    return { value: [{ id: 'owner', roles: ['owner'], grantedToV2: { siteGroup: { displayName: 'Owners' } } }, ...(f?.perms ?? [])] };
  }
  throw httpError(404, `Mock has no route for GET ${path}`);
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockGraph(options: IMockOptions = {}): IGraphTransport {
  const latency: number = options.latency ?? 350;
  const wait = (): Promise<void> => sleep(latency * (0.4 + Math.random() * 1.2));
  const guard = (): void => {
    if (options.fail === 'forbidden') throw httpError(403, 'Authorization_RequestDenied');
    if (options.fail === 'throttled') throw httpError(429, 'Too many requests', { 'retry-after': '1' });
  };
  return {
    get: async (path) => {
      await wait();
      guard();
      return get(path);
    },
    post: async (path, body: any) => {
      await wait();
      guard();
      if (path === '/$batch') {
        return {
          responses: body.requests.map((r: any) => {
            try {
              return { id: r.id, status: 200, body: get(r.url) };
            } catch (e: any) {
              return { id: r.id, status: e.statusCode ?? 500, body: { error: { message: e.message } } };
            }
          })
        };
      }
      if (path === '/search/query') return search(body);
      const m: RegExpExecArray | null = /^\/groups\/([^/]+)\/owners\/\$ref$/.exec(path);
      if (m) {
        const s: IMockSite | undefined = byGroup(m[1]);
        const user: string = String(body['@odata.id']).split('/').pop() ?? '';
        if (!s || !PEOPLE[user]) throw httpError(404, 'Not found');
        if (!s.owners.includes(user)) s.owners.push(user);
        s.members = s.members.filter((x) => x !== user);
        return {};
      }
      throw httpError(404, `Mock has no route for POST ${path}`);
    },
    delete: async (path) => {
      await wait();
      guard();
      const m: RegExpExecArray | null = /^\/drives\/d-([^/]+)\/items\/([^/]+)\/permissions\/([^/]+)$/.exec(path);
      const f: IFile | undefined = m ? SITES.find((s) => s.key === m[1])?.files.find((x) => x.id === m[2]) : undefined;
      if (!m || !f) throw httpError(404, 'Not found');
      f.perms = f.perms.filter((p) => p.id !== m[3]);
      return undefined;
    }
  };
}

/** SharePoint REST: group id and site admins (for the site without a group). */
export function createMockSpRest(): SpGet {
  return async (url: string) => {
    await sleep(150);
    const key: string | undefined = /\/sites\/([^/]+)\//.exec(url)?.[1];
    const s: IMockSite | undefined = SITES.find((x) => x.key === key);
    if (!s) throw httpError(404, 'Not found');
    if (url.includes('/_api/site?')) return { GroupId: s.groupId ?? '00000000-0000-0000-0000-000000000000' };
    if (url.includes('/_api/web/siteusers')) {
      return { value: s.owners.map((o) => ({ Title: PEOPLE[o].name, Email: PEOPLE[o].mail, LoginName: `i:0#.f|membership|${PEOPLE[o].mail}`, PrincipalType: 1, IsSiteAdmin: true })) };
    }
    throw httpError(404, `Mock has no SP route for ${url}`);
  };
}
