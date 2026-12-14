/* eslint-disable @typescript-eslint/no-explicit-any */
import type { GraphService } from './GraphService';

/** A group member who can be promoted to owner. */
export interface IMember {
  id: string;
  displayName: string;
  mail?: string;
}

export type SharingKind = 'anonymousLink' | 'organizationLink' | 'guestLink' | 'guest';

/** A permission on a file that gives someone outside the organization access. */
export interface IExternalPermission {
  id: string;
  kind: SharingKind;
  /** Who it's shared with: guest names/emails, or empty for an anonymous link. */
  grantees: string[];
  roles: string[];
  /** Link URL, for links. */
  linkUrl?: string;
  expires?: string;
}

function str(value: any): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function isGuestIdentity(identity: any): boolean {
  const who: any = identity?.user ?? identity?.siteUser ?? identity;
  const login: string = String(who?.loginName ?? '');
  const email: string = String(who?.email ?? '');
  const userType: string = String(who?.userType ?? '');
  return /#ext#/i.test(login) || /#ext#/i.test(email) || /^guest$/i.test(userType) || /urn%3aspo%3aguest|urn:spo:guest/i.test(login);
}

function identityLabel(identity: any): string | undefined {
  const user: any = identity?.user ?? identity?.siteUser ?? identity;
  return str(user?.email) ?? str(user?.displayName) ?? str(user?.loginName);
}

/**
 * Picks the permissions that reach people outside the organization:
 * anonymous links, links granted to guests, and direct grants to guests.
 * Owner and inherited permissions are left out: they can't be removed here.
 */
export function externalPermissions(raw: any): IExternalPermission[] {
  const list: any[] = Array.isArray(raw?.value) ? raw.value : [];
  const out: IExternalPermission[] = [];
  for (const p of list) {
    const id: string | undefined = str(p?.id);
    const roles: string[] = Array.isArray(p?.roles) ? p.roles : [];
    if (!id || roles.indexOf('owner') !== -1 || p?.inheritedFrom) {
      continue;
    }
    const identities: any[] = [
      ...(Array.isArray(p.grantedToIdentitiesV2) ? p.grantedToIdentitiesV2 : []),
      ...(Array.isArray(p.grantedToIdentities) ? p.grantedToIdentities : []),
      ...(p.grantedToV2 ? [p.grantedToV2] : []),
      ...(p.grantedTo ? [p.grantedTo] : [])
    ];
    const guests: string[] = Array.from(
      new Set(identities.filter(isGuestIdentity).map(identityLabel).filter((l): l is string => !!l))
    );
    if (p.link) {
      const scope: string = String(p.link.scope ?? '');
      if (scope === 'anonymous') {
        out.push({ id, kind: 'anonymousLink', grantees: [], roles, linkUrl: str(p.link.webUrl), expires: str(p.expirationDateTime) });
      } else if (guests.length > 0) {
        out.push({ id, kind: 'guestLink', grantees: guests, roles, linkUrl: str(p.link.webUrl), expires: str(p.expirationDateTime) });
      }
    } else if (guests.length > 0) {
      out.push({ id, kind: 'guest', grantees: guests, roles, expires: str(p.expirationDateTime) });
    }
  }
  return out;
}

export function mapMembers(raw: any[]): IMember[] {
  return raw
    .filter((m) => str(m?.id) && (!m['@odata.type'] || m['@odata.type'] === '#microsoft.graph.user'))
    .map((m) => ({ id: m.id, displayName: str(m.displayName) ?? str(m.mail) ?? m.id, ...(str(m.mail) ? { mail: m.mail } : {}) }));
}

function seg(value: string): string {
  return encodeURIComponent(value);
}

/**
 * Guarded write actions. Each one is a single change on a single item, run
 * only after the user confirms it in the UI. Graph still checks the user's
 * own rights: only a real owner can add owners or change sharing.
 */
export class ActionService {
  private readonly _graph: GraphService;

  public constructor(graph: GraphService) {
    this._graph = graph;
  }

  /** Group members that are people and not owners yet. */
  public async listPromotableMembers(groupId: string): Promise<IMember[]> {
    const [members, owners] = await Promise.all([
      this._graph.getAll(`/groups/${seg(groupId)}/members?$select=id,displayName,mail&$top=100`, 300),
      this._graph.getAll(`/groups/${seg(groupId)}/owners?$select=id&$top=100`, 300)
    ]);
    const ownerIds: Set<string> = new Set(owners.map((o: any) => o?.id));
    return mapMembers(members)
      .filter((m) => !ownerIds.has(m.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  /** POST /groups/{id}/owners/$ref */
  public async addOwner(groupId: string, userId: string): Promise<void> {
    await this._graph.post(`/groups/${seg(groupId)}/owners/$ref`, {
      '@odata.id': `https://graph.microsoft.com/v1.0/directoryObjects/${seg(userId)}`
    });
  }

  /** Permissions on a file that reach people outside the organization. */
  public async listExternalPermissions(driveId: string, itemId: string): Promise<IExternalPermission[]> {
    return externalPermissions(await this._graph.get(`/drives/${seg(driveId)}/items/${seg(itemId)}/permissions`));
  }

  /** DELETE /drives/{driveId}/items/{itemId}/permissions/{permId} */
  public async stopSharing(driveId: string, itemId: string, permissionId: string): Promise<void> {
    await this._graph.delete(`/drives/${seg(driveId)}/items/${seg(itemId)}/permissions/${seg(permissionId)}`);
  }
}
