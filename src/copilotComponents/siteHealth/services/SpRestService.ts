/**
 * SharePoint REST calls the component needs where Graph has no equivalent:
 * the group behind a site and the site collection admins of sites without a
 * group. Implemented with spHttpClient in the component; may be missing when
 * the host does not provide it (then those checks report "couldn't check").
 */
export type SpGet = (absoluteUrl: string) => Promise<unknown>;

export interface ISiteAdmin {
  name: string;
  email?: string;
}

const EMPTY_GUID: string = '00000000-0000-0000-0000-000000000000';
const SYSTEM_ACCOUNTS: RegExp = /^(SHAREPOINT\\system|app@sharepoint|i:0i\.t\|00000003-0000-0ff1-ce00-000000000000)/i;

function trimUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapGroupId(raw: any): string | undefined {
  const id: unknown = raw?.GroupId ?? raw?.d?.GroupId;
  return typeof id === 'string' && id && id !== EMPTY_GUID ? id : undefined;
}

export function mapSiteAdmins(raw: any): ISiteAdmin[] {
  const list: any[] = Array.isArray(raw?.value) ? raw.value : Array.isArray(raw?.d?.results) ? raw.d.results : [];
  return list
    .filter((u) => u?.IsSiteAdmin !== false && typeof u?.Title === 'string' && !SYSTEM_ACCOUNTS.test(String(u.LoginName ?? '')))
    .filter((u) => u.PrincipalType === undefined || u.PrincipalType === 1)
    .map((u) => ({ name: u.Title, email: typeof u.Email === 'string' && u.Email ? u.Email : undefined }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class SpRestService {
  private readonly _get: SpGet;

  public constructor(get: SpGet) {
    this._get = get;
  }

  /** The Microsoft 365 group id behind a site, or undefined when it has none. */
  public async getGroupId(siteUrl: string): Promise<string | undefined> {
    return mapGroupId(await this._get(`${trimUrl(siteUrl)}/_api/site?$select=GroupId`));
  }

  /** Site collection admins that are people (no system accounts, no groups). */
  public async getSiteAdmins(siteUrl: string): Promise<ISiteAdmin[]> {
    return mapSiteAdmins(
      await this._get(`${trimUrl(siteUrl)}/_api/web/siteusers?$filter=IsSiteAdmin eq true&$select=Title,Email,LoginName,PrincipalType,IsSiteAdmin`)
    );
  }
}
