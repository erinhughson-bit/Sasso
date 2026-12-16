import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { kvs } from '@forge/kvs';
import { saveSalonFeatureRecord } from './salonFeaturePersistence.js';
import { createSalonBookingHandlers, getSalonServiceWorkspace } from './salonWorkspace.js';

test('promotions save, reload, edit and deactivate with existing salon permissions', async (t) => {
  const memberKey = (id) => `sasso-salon-access-member-v1:${createHash('sha256').update(id).digest('hex')}`;
  const values = new Map([
    ['sasso-salon-access-owner-v1', { accountId: 'owner', displayName: 'Owner' }],
    [memberKey('stylist'), {
      accountId: 'stylist', role: 'stylist', stylistId: 'stylist-1',
      stylistName: 'Stylist', displayName: 'Stylist',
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
      where(key, condition) {
        assert.equal(key, 'key');
        prefix = condition.values[0];
        return this;
      },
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

  const owner = { accountId: 'owner' };
  const record = {
    id: 'promotion-1', title: 'Color special', stylistId: 'stylist-1',
    description: 'Color service', promotionalPrice: 75, startDate: '', endDate: '', active: true,
  };
  const saved = await saveSalonFeatureRecord(owner, { collection: 'promotions', record });
  assert.deepEqual((await getSalonServiceWorkspace(owner)).promotions, [saved]);
  assert.deepEqual((await getSalonServiceWorkspace({ accountId: 'stylist' })).promotions, [saved]);
  assert.deepEqual((await getSalonServiceWorkspace({ accountId: 'receptionist' })).promotions, []);
  await assert.rejects(
    saveSalonFeatureRecord({ accountId: 'stylist' }, { collection: 'promotions', record }),
    /owner or a manager/
  );
  const updated = await saveSalonFeatureRecord(owner, {
    collection: 'promotions', record: { ...saved, title: 'Updated', active: false },
  });
  assert.deepEqual((await getSalonServiceWorkspace(owner)).promotions, [updated]);
});

test('promotion appointment payload uses existing pricing, conflict and stylist permissions', async () => {
  const values = new Map([['sasso-salon-service-catalog-initialized-v1', true]]);
  const storage = {
    get: async (key) => values.get(key),
    set: async (key, value, options = {}) => {
      if (options.keyPolicy === 'FAIL_IF_EXISTS' && values.has(key)) {
        throw new Error('Key already exists.');
      }
      values.set(key, value);
    },
    delete: async (key) => values.delete(key),
    transact: () => {
      const operations = [];
      return {
        set(key, value) { operations.push([key, value]); return this; },
        async execute() { operations.forEach(([key, value]) => values.set(key, value)); },
      };
    },
  };
  const handlers = createSalonBookingHandlers({
    storage,
    getAccess: async () => ({ role: 'stylist', stylistId: 'stylist-1' }),
    listCollection: async (prefix) => [...values.entries()]
      .filter(([key]) => key.startsWith(prefix)).map(([, value]) => value),
  });
  const payload = {
    client: { name: 'Test Client', email: 'client@example.test', phone: '' },
    date: '2030-01-15', time: '10:00', stylistId: 'stylist-1', stylistName: 'Test Stylist',
    customService: { name: 'Color special', price: 75, durationMinutes: 60 },
    durationMinutes: 60,
  };
  const saved = await handlers.createSalonAppointment({}, payload);
  assert.equal(saved.appointment.service, 'Color special');
  assert.equal(saved.appointment.stylistId, 'stylist-1');
  assert.equal(saved.appointment.servicePrice, 75);
  await assert.rejects(handlers.createSalonAppointment({}, payload), /already has an appointment/);
  await assert.rejects(
    handlers.createSalonAppointment({}, { ...payload, stylistId: 'stylist-2' }),
    /cannot create appointments/
  );
  const undetermined = await handlers.createSalonAppointment({}, {
    ...payload,
    time: '12:00',
    customService: { ...payload.customService, price: 0 },
    appointmentPricingMode: 'custom',
    priceUndetermined: true,
  });
  assert.equal(undetermined.appointment.servicePrice, null);
});
