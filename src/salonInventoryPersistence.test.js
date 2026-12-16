import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  saveInventoryItem,
  updateInventoryItemQuantity,
  deleteInventoryItem,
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

test('Saving an inventory item', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const result = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  assert.strictEqual(result.brandLine, 'IGORA');
  assert.strictEqual(result.product, '7-8-0');
  assert.strictEqual(result.unopenedPackages, 5);
  assert.strictEqual(result.openedRemainder, 15);
  assert.ok(result.id);
  assert.ok(result.createdAt);
  assert.ok(result.updatedAt);
});

test('Invalid inventory item is rejected', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  try {
    await saveInventoryItem(null, {
      brandLine: 'IGORA',
      product: '',
      category: 'Color',
      packageType: 'tube',
      packageSize: 60,
      packageUnit: 'g',
      unopenedPackages: 5,
      openedRemainder: 15,
      reorderAt: 2,
    }, { storage, getAccess });
    assert.fail('Should have thrown error for empty product');
  } catch (err) {
    assert.match(err.message, /product name/i);
  }
});

test('Invalid package size is rejected', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  try {
    await saveInventoryItem(null, {
      brandLine: 'IGORA',
      product: '7-8-0',
      category: 'Color',
      packageType: 'tube',
      packageSize: -5,
      packageUnit: 'g',
      unopenedPackages: 5,
      openedRemainder: 15,
      reorderAt: 2,
    }, { storage, getAccess });
    assert.fail('Should have thrown error for negative package size');
  } catch (err) {
    assert.match(err.message, /package size/i);
  }
});

test('Invalid opened remainder is rejected', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  try {
    await saveInventoryItem(null, {
      brandLine: 'IGORA',
      product: '7-8-0',
      category: 'Color',
      packageType: 'tube',
      packageSize: 60,
      packageUnit: 'g',
      unopenedPackages: 5,
      openedRemainder: 70,
      reorderAt: 2,
    }, { storage, getAccess });
    assert.fail('Should have thrown error for opened amount >= package size');
  } catch (err) {
    assert.match(err.message, /between 0 and the package size/i);
  }
});

test('Non-owner cannot save inventory', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('stylist');

  try {
    await saveInventoryItem(null, {
      brandLine: 'IGORA',
      product: '7-8-0',
      category: 'Color',
      packageType: 'tube',
      packageSize: 60,
      packageUnit: 'g',
      unopenedPackages: 5,
      openedRemainder: 15,
      reorderAt: 2,
    }, { storage, getAccess });
    assert.fail('Should have thrown permission error');
  } catch (err) {
    assert.match(err.message, /owner or a manager/i);
  }
});

test('Updating inventory item quantity', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const saved = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  await new Promise(resolve => setTimeout(resolve, 2));

  const updated = await updateInventoryItemQuantity(null, {
    itemId: saved.id,
    unopenedPackages: 3,
  }, { storage, getAccess });

  assert.strictEqual(updated.unopenedPackages, 3);
  assert.strictEqual(updated.id, saved.id);
  assert.ok(updated.updatedAt > saved.updatedAt);
});

test('Updating quantity on non-existent item fails', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  try {
    await updateInventoryItemQuantity(null, {
      itemId: 'nonexistent-id',
      unopenedPackages: 3,
    }, { storage, getAccess });
    assert.fail('Should have thrown error for non-existent item');
  } catch (err) {
    assert.match(err.message, /no longer exists/i);
  }
});

test('Invalid unopened packages on update is rejected', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const saved = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  try {
    await updateInventoryItemQuantity(null, {
      itemId: saved.id,
      unopenedPackages: -1,
    }, { storage, getAccess });
    assert.fail('Should have thrown error for negative packages');
  } catch (err) {
    assert.match(err.message, /whole number/i);
  }
});

test('Deleting an inventory item', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const saved = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  const result = await deleteInventoryItem(null, saved.id, { storage, getAccess });

  assert.strictEqual(result.deleted, true);
  assert.strictEqual(result.itemId, saved.id);
  assert.ok(!storage.values.has(`sasso-salon-inventory-item-v1:${saved.id}`));
});

test('Non-owner cannot delete inventory', async () => {
  const storage = createMemoryStorage();
  const getAccessOwner = async () => createMockAccess('owner');
  const getAccessStylist = async () => createMockAccess('stylist');

  const saved = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess: getAccessOwner });

  try {
    await deleteInventoryItem(null, saved.id, { storage, getAccess: getAccessStylist });
    assert.fail('Should have thrown permission error');
  } catch (err) {
    assert.match(err.message, /owner or a manager/i);
  }
});

test('Category defaults to Other if invalid', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const result = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'InvalidCategory',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  assert.strictEqual(result.category, 'Other');
});

test('Package type defaults to tube if invalid', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const result = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'invalid',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  assert.strictEqual(result.packageType, 'tube');
});

test('Package unit defaults to g if invalid', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const result = await saveInventoryItem(null, {
    brandLine: 'IGORA',
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'invalid',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  assert.strictEqual(result.packageUnit, 'g');
});

test('Brand line is truncated to 100 characters', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => createMockAccess('owner');

  const longBrandLine = 'a'.repeat(150);
  const result = await saveInventoryItem(null, {
    brandLine: longBrandLine,
    product: '7-8-0',
    category: 'Color',
    packageType: 'tube',
    packageSize: 60,
    packageUnit: 'g',
    unopenedPackages: 5,
    openedRemainder: 15,
    reorderAt: 2,
  }, { storage, getAccess });

  assert.strictEqual(result.brandLine.length, 100);
});
