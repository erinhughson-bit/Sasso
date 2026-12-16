import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import {
  saveNewSalonClient,
  updateSalonClient,
} from './salonWorkspace.js';

const createMemoryStorage = () => {
  const values = new Map();
  return {
    values,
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
        set(key, value) {
          operations.push({ type: 'set', key, value });
          return this;
        },
        delete(key) {
          operations.push({ type: 'delete', key });
          return this;
        },
        async execute() {
          for (const op of operations) {
            if (op.type === 'set') {
              values.set(op.key, op.value);
            } else if (op.type === 'delete') {
              values.delete(op.key);
            }
          }
        },
      };
    },
    query: () => {
      let whereCondition = null;
      return {
        where(key, condition) {
          whereCondition = { key, condition };
          return this;
        },
        limit(n) {
          return this;
        },
        cursor(c) {
          return this;
        },
        async getMany() {
          if (whereCondition && whereCondition.condition.type === 'beginsWith') {
            const prefix = whereCondition.condition.value;
            const results = [];
            for (const [key, value] of values.entries()) {
              if (key.startsWith(prefix)) {
                results.push({ key, value });
              }
            }
            return { results, nextCursor: null };
          }
          return { results: [], nextCursor: null };
        },
      };
    },
  };
};

const createMockAccess = (role = 'owner') => ({
  role,
  stylistId: role === 'stylist' ? 'stylist-123' : undefined,
  displayName: 'Test User',
});

const createReadCollection = (storage) => async (prefix) => {
  const results = [];
  let cursor;
  do {
    let query = storage
      .query()
      .where('key', { type: 'beginsWith', value: prefix })
      .limit(100);
    if (cursor) {
      query = query.cursor(cursor);
    }
    const page = await query.getMany();
    results.push(...page.results.map((entry) => entry.value));
    cursor = page.nextCursor;
  } while (cursor);
  return results;
};

test('Creating a client', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const result = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '555-1234',
    birthday: '1990-05-15',
    preference: 'Prefers morning appointments',
  }, { storage, getAccess, listCollection });

  assert.strictEqual(result.name, 'Sarah Johnson');
  assert.strictEqual(result.email, 'sarah@example.com');
  assert.strictEqual(result.phone, '555-1234');
  assert.strictEqual(result.birthday, '1990-05-15');
  assert.strictEqual(result.preference, 'Prefers morning appointments');
  assert.strictEqual(result.initials, 'SJ');
  assert.ok(result.id.includes('salon-client-'));
});

test('Creating duplicate client by email throws error', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '555-1234',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  try {
    await saveNewSalonClient(null, {
      name: 'Different Name',
      email: 'sarah@example.com',
      phone: '555-5678',
      birthday: '',
      preference: '',
    }, { storage, getAccess, listCollection });
    assert.fail('Should have thrown an error for duplicate email');
  } catch (err) {
    assert.match(err.message, /email address already exists/i);
  }
});

test('Email normalization is consistent', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const result = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'SARAH@EXAMPLE.COM',
    phone: '',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  assert.strictEqual(result.email, 'sarah@example.com');
});

test('Editing client preserves ID', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const created = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '555-1234',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  const updated = await updateSalonClient(null, {
    clientId: created.id,
    name: 'Sarah J. Johnson',
    email: 'sarah@example.com',
    phone: '555-5678',
    birthday: '1990-05-15',
    preference: 'Prefers afternoons',
  }, { storage, getAccess, listCollection });

  assert.strictEqual(updated.id, created.id);
  assert.strictEqual(updated.name, 'Sarah J. Johnson');
  assert.strictEqual(updated.phone, '555-5678');
  assert.strictEqual(updated.birthday, '1990-05-15');
  assert.strictEqual(updated.preference, 'Prefers afternoons');
});

test('Changing email during edit creates new storage key', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const created = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '555-1234',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  const oldKey = `sasso-salon-service-booking-client-v1:${
    createHash('sha256').update('sarah@example.com').digest('hex')
  }`;
  const newKey = `sasso-salon-service-booking-client-v1:${
    createHash('sha256').update('newemail@example.com').digest('hex')
  }`;

  const updated = await updateSalonClient(null, {
    clientId: created.id,
    name: 'Sarah Johnson',
    email: 'newemail@example.com',
    phone: '555-1234',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  assert.strictEqual(updated.email, 'newemail@example.com');
  assert.ok(!storage.values.has(oldKey), 'Old key should be deleted');
  assert.ok(storage.values.has(newKey), 'New key should exist');
});

test('Duplicate email on edit throws error', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const client1 = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  const client2 = await saveNewSalonClient(null, {
    name: 'John Smith',
    email: 'john@example.com',
    phone: '',
    birthday: '',
    preference: '',
  }, { storage, getAccess, listCollection });

  try {
    await updateSalonClient(null, {
      clientId: client1.id,
      name: 'Sarah Johnson',
      email: 'john@example.com',
      phone: '',
      birthday: '',
      preference: '',
    }, { storage, getAccess, listCollection });
    assert.fail('Should have thrown error for duplicate email');
  } catch (err) {
    assert.match(err.message, /email address already exists/i);
  }
});

test('Non-owner cannot create client', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('stylist');
  const listCollection = createReadCollection(storage);

  try {
    await saveNewSalonClient(null, {
      name: 'Sarah Johnson',
      email: 'sarah@example.com',
      phone: '',
      birthday: '',
      preference: '',
    }, { storage, getAccess, listCollection });
    assert.fail('Should have thrown permission error');
  } catch (err) {
    assert.match(err.message, /owner or a manager/i);
  }
});

test('Non-owner cannot update client', async () => {
  const storage = createMemoryStorage();
  const getAccessOwner = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const created = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '',
    birthday: '',
    preference: '',
  }, { storage, getAccess: getAccessOwner, listCollection });

  const getAccessStylist = async () => createMockAccess('stylist');
  try {
    await updateSalonClient(null, {
      clientId: created.id,
      name: 'Sarah J. Johnson',
      email: 'sarah@example.com',
      phone: '555-9999',
      birthday: '',
      preference: '',
    }, { storage, getAccess: getAccessStylist, listCollection });
    assert.fail('Should have thrown permission error');
  } catch (err) {
    assert.match(err.message, /owner or a manager/i);
  }
});

test('Invalid email throws error', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  try {
    await saveNewSalonClient(null, {
      name: 'Sarah Johnson',
      email: 'not-an-email',
      phone: '',
      birthday: '',
      preference: '',
    }, { storage, getAccess, listCollection });
    assert.fail('Should have thrown error for invalid email');
  } catch (err) {
    assert.match(err.message, /valid client email/i);
  }
});

test('Empty name throws error', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  try {
    await saveNewSalonClient(null, {
      name: '   ',
      email: 'sarah@example.com',
      phone: '',
      birthday: '',
      preference: '',
    }, { storage, getAccess, listCollection });
    assert.fail('Should have thrown error for empty name');
  } catch (err) {
    assert.match(err.message, /client name/i);
  }
});

test('Preference field is truncated to 500 characters', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const longPreference = 'a'.repeat(600);
  const result = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '',
    birthday: '',
    preference: longPreference,
  }, { storage, getAccess, listCollection });

  assert.strictEqual(result.preference.length, 500);
});

test('Birthday field is truncated to YYYY-MM-DD format', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');
  const listCollection = createReadCollection(storage);

  const result = await saveNewSalonClient(null, {
    name: 'Sarah Johnson',
    email: 'sarah@example.com',
    phone: '',
    birthday: '1990-05-15T10:30:00.000Z',
    preference: '',
  }, { storage, getAccess, listCollection });

  assert.strictEqual(result.birthday, '1990-05-15');
});
