import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { kvs } from '@forge/kvs';
import { getSalonServiceWorkspace, saveSalonStylist } from './salonWorkspace.js';

test('saved dashboard stylists reload from Forge with their original IDs for salon members', async (t) => {
  const memberKey = (id) => `sasso-salon-access-member-v1:${createHash('sha256').update(id).digest('hex')}`;
  const values = new Map([
    ['sasso-salon-access-owner-v1', { accountId: 'owner', displayName: 'Owner' }],
    [memberKey('manager'), { accountId: 'manager', role: 'manager', displayName: 'Manager' }],
    [memberKey('stylist'), {
      accountId: 'stylist', role: 'stylist', displayName: 'Stylist', stylistId: 'preview-stylist-123',
    }],
    [memberKey('receptionist'), {
      accountId: 'receptionist', role: 'receptionist', displayName: 'Receptionist',
    }],
    ['sasso-salon-service-catalog-initialized-v1', true],
  ]);
  t.mock.method(kvs, 'get', async (key) => values.get(key));
  t.mock.method(kvs, 'set', async (key, value) => values.set(key, value));
  t.mock.method(kvs, 'query', () => {
    let prefix = '';
    let offset = 0;
    return {
      where(key, condition) { prefix = condition.values[0]; return this; },
      limit() { return this; },
      cursor(value) { offset = Number(value); return this; },
      async getMany() {
        const matches = [...values.entries()].filter(([key]) => key.startsWith(prefix));
        return {
          results: matches.slice(offset, offset + 1).map(([key, value]) => ({ key, value })),
          nextCursor: offset + 1 < matches.length ? String(offset + 1) : undefined,
        };
      },
    };
  });

  const preserved = await saveSalonStylist({ accountId: 'owner' }, {
    id: 'preview-stylist-123', name: 'Existing Stylist', role: 'Colorist', bio: 'Salon professional',
    photoDataUrl: 'preview-only',
  });
  assert.deepEqual(preserved, {
    id: 'preview-stylist-123', name: 'Existing Stylist', role: 'Colorist', bio: 'Salon professional',
  });
  const created = await saveSalonStylist({ accountId: 'manager' }, {
    name: 'New Stylist', role: 'Stylist', bio: 'Salon professional',
  });
  assert.match(created.id, /^salon-stylist-/);
  assert.notEqual(created.id, preserved.id);
  for (const accountId of ['owner', 'manager', 'stylist', 'receptionist']) {
    const workspace = await getSalonServiceWorkspace({ accountId });
    assert.deepEqual(workspace.stylists, [preserved, created]);
  }
  await assert.rejects(
    saveSalonStylist({ accountId: 'stylist' }, { name: 'No', role: 'Stylist', bio: 'No' }),
    /owner or a manager/
  );
  await assert.rejects(
    saveSalonStylist({ accountId: 'receptionist' }, { name: 'No', role: 'Stylist', bio: 'No' }),
    /owner or a manager/
  );
});

test('team saves reject invalid IDs and surface storage failures', async () => {
  const getAccess = async () => ({ role: 'owner' });
  const payload = { id: 'bad id', name: 'Stylist', role: 'Stylist', bio: 'Bio' };
  await assert.rejects(
    saveSalonStylist(null, payload, { getAccess, storage: {} }),
    /valid stylist ID/
  );
  await assert.rejects(
    saveSalonStylist(null, { ...payload, id: 'existing-id' }, {
      getAccess,
      storage: { set: async () => { throw new Error('Storage unavailable'); } },
    }),
    /Storage unavailable/
  );
});
