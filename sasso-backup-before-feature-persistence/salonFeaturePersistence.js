import { randomUUID } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { getSalonMemberAccess } from './salonAccess.js';
import { isSalonManagementRole } from '../shared/salonPermissions.js';

const COLLECTIONS = {
  retailProducts: 'sasso-retail-product-v1:',
  inventoryHistory: 'sasso-inventory-history-v1:',
  promotions: 'sasso-promotion-v1:',
  communityEvents: 'sasso-community-event-v1:',
  eventSignups: 'sasso-event-signup-v1:',
};

const MANAGEMENT_ONLY = new Set(['retailProducts', 'promotions']);

const isRecord = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const saveSalonFeatureRecord = async (context, payload) => {
  const access = await getSalonMemberAccess(context);

  if (!isRecord(payload) || !isRecord(payload.record)) {
    throw new Error('A valid record is required.');
  }

  const collection = payload.collection;
  if (typeof collection !== 'string' ||
      !Object.prototype.hasOwnProperty.call(COLLECTIONS, collection)) {
    throw new Error('Unsupported salon record type.');
  }

  if (MANAGEMENT_ONLY.has(collection) &&
      !isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage this record.');
  }

  if (collection === 'inventoryHistory' && access.role === 'receptionist') {
    throw new Error('Receptionists cannot modify inventory history.');
  }

  const id = typeof payload.record.id === 'string' && payload.record.id.trim()
    ? payload.record.id.trim()
    : randomUUID();

  if (!/^[A-Za-z0-9._:-]{1,255}$/.test(id)) {
    throw new Error('The record ID is invalid.');
  }

  const savedRecord = {
    ...payload.record,
    id,
    updatedAt: new Date().toISOString(),
  };

  await kvs.set(`${COLLECTIONS[collection]}${id}`, savedRecord);
  return savedRecord;
};

export const saveEducationLibrary = async (context, payload) => {
  const access = await getSalonMemberAccess(context);

  if (!isRecord(payload) || !isRecord(payload.library)) {
    throw new Error('A valid education library is required.');
  }

  const savedLibrary = {
    ...payload.library,
    updatedAt: new Date().toISOString(),
  };

  await kvs.set(
    `sasso-education-library-v1:${access.accountId}`,
    savedLibrary
  );

  return savedLibrary;
};

export const getEducationLibrary = async (context) => {
  const access = await getSalonMemberAccess(context);
  return (await kvs.get(`sasso-education-library-v1:${access.accountId}`)) || {};
};
