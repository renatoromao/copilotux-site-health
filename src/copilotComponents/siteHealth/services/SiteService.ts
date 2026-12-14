/* eslint-disable @typescript-eslint/no-explicit-any */
import type { INormalizedProps, IResolvedScope, ISite } from '../models/types';
import { GraphError, type GraphService } from './GraphService';
import type { SpRestService } from './SpRestService';
import { siteNameFromUrl } from './format';

const SITE_SELECT: string = 'id,webUrl,displayName,name,lastModifiedDateTime';

function str(value: any): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function mapSite(raw: any, groupId?: string): ISite | undefined {
  const id: string | undefined = str(raw?.id);
  const webUrl: string | undefined = str(raw?.webUrl);
  if (!id || !webUrl) {
    return undefined;
  }
  return {
    id,
    title: str(raw.displayName) ?? str(raw.name) ?? siteNameFromUrl(webUrl),
    webUrl: webUrl.replace(/\/+$/, ''),
    kind: groupId ? 'group' : 'unknown',
    ...(groupId ? { groupId } : {}),
    ...(str(raw.lastModifiedDateTime) ? { lastModified: raw.lastModifiedDateTime } : {})
  };
}

/** "https://host/sites/hr" → "/sites/host:/sites/hr" (Graph site by path). */
export function sitePathFromUrl(url: string): string | undefined {
  const match: RegExpExecArray | null = /^https:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(url.trim());
  if (!match) {
    return undefined;
  }
  const path: string = (match[2] ?? '').replace(/\/+$/, '');
  // Drop page or library parts after the site path: /sites/hr/SitePages/Home.aspx → /sites/hr
  const sitePath: string = /^\/(sites|teams|personal)\/[^/]+/i.exec(path)?.[0] ?? '';
  return sitePath ? `/sites/${match[1]}:${sitePath}` : `/sites/${match[1]}`;
}

/** Picks the best match for a title: exact (case-insensitive), then starts with, then the first. */
export function bestSiteMatch(sites: ISite[], title: string): ISite | undefined {
  const t: string = title.toLowerCase();
  return (
    sites.find((s) => s.title.toLowerCase() === t) ??
    sites.find((s) => siteNameFromUrl(s.webUrl).toLowerCase() === t) ??
    sites.find((s) => s.title.toLowerCase().startsWith(t)) ??
    sites[0]
  );
}

/** Resolves which sites are in scope and which group each one belongs to. */
export class SiteService {
  private readonly _graph: GraphService;
  private readonly _sp: SpRestService | undefined;

  public constructor(graph: GraphService, sp?: SpRestService) {
    this._graph = graph;
    this._sp = sp;
  }

  public async resolve(props: INormalizedProps, limit: number): Promise<IResolvedScope> {
    switch (props.scope) {
      case 'followed':
        return this._followed(limit);
      case 'site':
        return { sites: [await this._one(props.site ?? '')], moreAvailable: false };
      default:
        return this._owned(limit);
    }
  }

  /**
   * Fills in groupId/kind for sites resolved without them (followed, one site),
   * through SharePoint REST. Leaves kind "unknown" when REST is unavailable.
   */
  public async ensureGroup(site: ISite): Promise<ISite> {
    if (site.kind !== 'unknown' || !this._sp) {
      return site;
    }
    try {
      const groupId: string | undefined = await this._sp.getGroupId(site.webUrl);
      return groupId ? { ...site, kind: 'group', groupId } : { ...site, kind: 'noGroup' };
    } catch {
      return site;
    }
  }

  private async _owned(limit: number): Promise<IResolvedScope> {
    const groups: any[] = await this._graph.getAll(
      '/me/ownedObjects/microsoft.graph.group?$select=id,displayName,groupTypes,resourceProvisioningOptions&$top=100'
    );
    const unified: any[] = groups
      .filter((g) => str(g?.id) && Array.isArray(g.groupTypes) && g.groupTypes.indexOf('Unified') !== -1)
      .sort((a, b) => String(a.displayName ?? '').localeCompare(String(b.displayName ?? '')));
    const sites: ISite[] = [];
    let index: number = 0;
    // Some groups have no site yet; keep going until the cap is filled.
    while (sites.length < limit && index < unified.length) {
      const slice: any[] = unified.slice(index, index + (limit - sites.length));
      index += slice.length;
      const responses = await this._graph.batch(
        slice.map((g) => ({ id: g.id, url: `/groups/${g.id}/sites/root?$select=${SITE_SELECT}` }))
      );
      for (const g of slice) {
        const response = responses.get(g.id);
        const site: ISite | undefined = response?.status === 200 ? mapSite(response.body, g.id) : undefined;
        if (site) {
          sites.push(site);
        }
      }
    }
    return { sites, moreAvailable: index < unified.length };
  }

  private async _followed(limit: number): Promise<IResolvedScope> {
    const raw: any[] = await this._graph.getAll(`/me/followedSites?$select=${SITE_SELECT}`, limit + 1);
    const sites: ISite[] = raw.map((s) => mapSite(s)).filter((s): s is ISite => s !== undefined);
    return { sites: sites.slice(0, limit), moreAvailable: sites.length > limit };
  }

  private async _one(site: string): Promise<ISite> {
    if (/^https:\/\//i.test(site)) {
      const path: string | undefined = sitePathFromUrl(site);
      if (path) {
        const found: ISite | undefined = mapSite(await this._graph.get(`${path}?$select=${SITE_SELECT}`));
        if (found) {
          return found;
        }
      }
      throw new GraphError('notFound', `Site not found: ${site}`, 404);
    }
    const raw: any = await this._graph.get(`/sites?search=${encodeURIComponent(site)}&$select=${SITE_SELECT}&$top=10`);
    const candidates: ISite[] = (Array.isArray(raw?.value) ? raw.value : [])
      .map((s: any) => mapSite(s))
      .filter((s: ISite | undefined): s is ISite => s !== undefined);
    const best: ISite | undefined = bestSiteMatch(candidates, site);
    if (!best) {
      throw new GraphError('notFound', `Site not found: ${site}`, 404);
    }
    return best;
  }
}
