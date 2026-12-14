import { GraphService } from './GraphService';
import { ActionService, externalPermissions } from './ActionService';

describe('externalPermissions', () => {
  it('finds anonymous links, guest links and guest grants; skips owners, inherited and internal', () => {
    const out = externalPermissions({
      value: [
        { id: 'own', roles: ['owner'], grantedToV2: { user: { email: 'x#EXT#@c.com' } } },
        { id: 'anon', roles: ['read'], link: { scope: 'anonymous', webUrl: 'https://c/:b:/a' }, expirationDateTime: '2027-01-01' },
        { id: 'org', roles: ['read'], link: { scope: 'organization', webUrl: 'https://c/:b:/o' } },
        {
          id: 'glink',
          roles: ['write'],
          link: { scope: 'users', webUrl: 'https://c/:b:/u' },
          grantedToIdentitiesV2: [{ siteUser: { email: 'guest@fabrikam.com', loginName: 'i:0#.f|membership|guest_fabrikam.com#ext#@c.onmicrosoft.com' } }]
        },
        { id: 'direct', roles: ['read'], grantedToV2: { user: { displayName: 'Bob', email: 'bob@fabrikam.com', userType: 'Guest' } } },
        { id: 'internal', roles: ['read'], grantedToV2: { user: { displayName: 'Ana', email: 'ana@c.com' } } },
        { id: 'inh', roles: ['read'], inheritedFrom: { id: 'root' }, link: { scope: 'anonymous' } }
      ]
    });
    expect(out.map((p) => [p.id, p.kind])).toEqual([
      ['anon', 'anonymousLink'],
      ['glink', 'guestLink'],
      ['direct', 'guest']
    ]);
    expect(out[0]).toMatchObject({ linkUrl: 'https://c/:b:/a', expires: '2027-01-01', grantees: [] });
    expect(out[1].grantees).toEqual(['guest@fabrikam.com']);
    expect(out[2].grantees).toEqual(['bob@fabrikam.com']);
  });
  it('handles an empty response', () => expect(externalPermissions(undefined)).toEqual([]));
});

describe('ActionService', () => {
  const make = (overrides: Record<string, jest.Mock>): { transport: Record<string, jest.Mock>; actions: ActionService } => {
    const transport = {
      get: jest.fn(() => Promise.resolve({ value: [] })),
      post: jest.fn(() => Promise.resolve({})),
      delete: jest.fn(() => Promise.resolve(undefined)),
      ...overrides
    };
    return { transport, actions: new ActionService(new GraphService(transport, { maxRetries: 0 })) };
  };

  it('adds an owner with an @odata.id reference', async () => {
    const { transport, actions } = make({});
    await actions.addOwner('g1', 'u1');
    expect(transport.post).toHaveBeenCalledWith('/groups/g1/owners/$ref', {
      '@odata.id': 'https://graph.microsoft.com/v1.0/directoryObjects/u1'
    });
  });

  it('stops sharing with a DELETE on the permission', async () => {
    const { transport, actions } = make({});
    await actions.stopSharing('d!1', 'i1', 'p1');
    expect(transport.delete).toHaveBeenCalledWith('/drives/d!1/items/i1/permissions/p1');
  });

  it('lists members who are people and not owners, sorted', async () => {
    const get = jest.fn((path: string) =>
      Promise.resolve(
        path.indexOf('/owners') !== -1
          ? { value: [{ id: 'u1' }] }
          : {
              value: [
                { id: 'u1', displayName: 'Owner' },
                { id: 'u3', displayName: 'Zoe', mail: 'zoe@c.com' },
                { id: 'u2', displayName: 'Ana' },
                { id: 'sp', displayName: 'App', '@odata.type': '#microsoft.graph.servicePrincipal' }
              ]
            }
      )
    );
    const { actions } = make({ get });
    await expect(actions.listPromotableMembers('g1')).resolves.toEqual([
      { id: 'u2', displayName: 'Ana' },
      { id: 'u3', displayName: 'Zoe', mail: 'zoe@c.com' }
    ]);
  });

  it('propagates Graph errors as GraphError', async () => {
    const { actions } = make({ post: jest.fn(() => Promise.reject(Object.assign(new Error('no'), { statusCode: 403 }))) });
    await expect(actions.addOwner('g', 'u')).rejects.toMatchObject({ kind: 'forbidden' });
  });
});
