import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSalonCollaborationHandlers } from '../src/salonCollaborations.js';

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
          operations.push([key, value]);
          return this;
        },
        async execute() {
          operations.forEach(([key, value]) => values.set(key, value));
        },
      };
    },
  };
};

const staff = [
  {
    accountId: 'account-hair',
    role: 'stylist',
    stylistId: 'stylist-hair',
    stylistName: 'Harper Hair',
    displayName: 'Harper',
  },
  {
    accountId: 'account-makeup',
    role: 'stylist',
    stylistId: 'stylist-makeup',
    stylistName: 'Morgan Makeup',
    displayName: 'Morgan',
  },
];

const createHandlers = (storage) => createSalonCollaborationHandlers({
  storage,
  getAccess: async (context) => {
    const member = staff.find((person) => person.accountId === context.accountId);
    return member
      ? {
        accountId: member.accountId,
        role: member.role,
        stylistId: member.stylistId,
      }
      : { accountId: context.accountId, role: 'manager', stylistId: '' };
  },
  getDirectory: async (context) => ({
    current: staff.find((person) => person.accountId === context.accountId),
    members: staff,
  }),
  listCollection: async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value),
  getServiceOffering: async (serviceId, stylistId) => {
    const service = {
      'service-hair': {
        id: 'service-hair',
        name: 'Bridal hair',
        price: 180,
        durationMinutes: 90,
        stylistId: 'stylist-hair',
        stylistName: 'Harper Hair',
      },
      'service-makeup': {
        id: 'service-makeup',
        name: 'Bridal makeup',
        price: 150,
        durationMinutes: 60,
        stylistId: 'stylist-makeup',
        stylistName: 'Morgan Makeup',
      },
    }[serviceId];
    if (!service || service.stylistId !== stylistId) {
      throw new Error('Service is not assigned to this stylist.');
    }
    return service;
  },
  now: () => new Date('2030-01-01T12:00:00.000Z'),
});

test('collaboration invitations persist acceptance, offers, and private notifications', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const { request } = await handlers.createSalonCollaborationRequest(
    { accountId: 'account-hair' },
    {
      recipientAccountId: 'account-makeup',
      requesterServiceId: 'service-hair',
      title: 'Bridal hair and makeup',
      desiredSpecialty: 'Makeup artist',
      description: 'A coordinated appointment for wedding guests.',
      expiresAt: '2030-06-30',
    }
  );

  assert.equal(request.status, 'Pending');
  await assert.rejects(
    handlers.respondToSalonCollaborationRequest(
      { accountId: 'account-hair' },
      { requestId: request.id, response: 'Accepted', recipientServiceId: 'service-makeup' }
    ),
    /no longer available/
  );

  const acceptPayload = {
      requestId: request.id,
      response: 'Accepted',
      recipientServiceId: 'service-makeup',
      visibility: 'professional',
  };
  const acceptResults = await Promise.allSettled([
    handlers.respondToSalonCollaborationRequest(
      { accountId: 'account-makeup' },
      acceptPayload
    ),
    handlers.respondToSalonCollaborationRequest(
      { accountId: 'account-makeup' },
      acceptPayload
    ),
  ]);
  const successfulAccepts = acceptResults.filter((result) => result.status === 'fulfilled');
  assert.equal(successfulAccepts.length, 1);
  const accepted = successfulAccepts[0].value;
  const requesterWorkspace = await handlers.getSalonCollaborationWorkspace(
    { accountId: 'account-hair' }
  );
  const recipientWorkspace = await handlers.getSalonCollaborationWorkspace(
    { accountId: 'account-makeup' }
  );

  assert.equal(accepted.request.status, 'Accepted');
  assert.equal(accepted.offer.visibility, 'professional');
  assert.equal(accepted.offer.totalPrice, 330);
  assert.equal(accepted.offer.durationMinutes, 150);
  assert.equal(requesterWorkspace.offers[0].id, accepted.offer.id);
  assert.equal(recipientWorkspace.offers[0].id, accepted.offer.id);
  const requesterAcceptedNotification = requesterWorkspace.notifications.find(
    (notification) => notification.title === 'Collaboration accepted'
  );
  const recipientAcceptedNotification = recipientWorkspace.notifications.find(
    (notification) => notification.title === 'Collaboration accepted'
  );
  assert.ok(requesterAcceptedNotification);
  assert.ok(recipientAcceptedNotification);
  assert.notEqual(
    requesterAcceptedNotification.id,
    recipientAcceptedNotification.id
  );

  const markedRead = await handlers.markSalonCollaborationNotificationRead(
    { accountId: 'account-hair' },
    { notificationId: requesterAcceptedNotification.id }
  );
  assert.equal(markedRead.isRead, true);
  assert.equal(recipientAcceptedNotification.isRead, false);
});

test('only linked salon stylists can invite a different linked stylist', async () => {
  const handlers = createHandlers(createMemoryStorage());
  await assert.rejects(
    handlers.createSalonCollaborationRequest(
      { accountId: 'account-manager' },
      {
        recipientAccountId: 'account-makeup',
        requesterServiceId: 'service-hair',
        title: 'Hair and makeup',
        desiredSpecialty: 'Makeup artist',
        description: 'A combined service.',
        expiresAt: '2030-06-30',
      }
    ),
    /Only an authorized stylist/
  );
  await assert.rejects(
    handlers.createSalonCollaborationRequest(
      { accountId: 'account-hair' },
      {
        recipientAccountId: 'account-hair',
        requesterServiceId: 'service-hair',
        title: 'Hair and makeup',
        desiredSpecialty: 'Makeup artist',
        description: 'A combined service.',
        expiresAt: '2030-06-30',
      }
    ),
    /Choose a different authorized stylist/
  );
});
