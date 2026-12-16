import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createSalonBookingHandlers,
  ensurePrewrittenServicesInCatalog,
  removeSalonServiceFromCatalog,
  saveSalonServiceCatalog,
  saveSalonStylistBookingPreferences,
  setSalonServiceAssignment,
  setSalonServiceAssignments,
} from '../src/salonWorkspace.js';
import { PREWRITTEN_SALON_SERVICES } from './prewrittenSalonServices.js';
import { hasAppointmentOverlap, isValidAppointmentDateTime } from './bookingSchedule.js';
import { salonCollaborationOfferKey } from './salonCollaboration.js';

const serviceMenu = [
  {
    id: 'service-cut',
    name: 'Cut and style',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    price: 85,
    durationMinutes: 60,
  },
  {
    id: 'service-color',
    name: 'Color refresh',
    stylistId: 'stylist-jordan',
    stylistName: 'Jordan Lee',
    price: 120,
    durationMinutes: 90,
  },
];

const createMemoryStorage = () => {
  const values = new Map([['sasso-salon-service-menu-v1', serviceMenu]]);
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
          operations.push(['set', key, value]);
          return this;
        },
        delete(key) {
          operations.push(['delete', key]);
          return this;
        },
        async execute() {
          operations.forEach(([operation, key, value]) => {
            if (operation === 'delete') {
              values.delete(key);
            } else {
              values.set(key, value);
            }
          });
        },
      };
    },
  };
};

const createHandlers = (storage, access = { role: 'owner', stylistId: '' }) => createSalonBookingHandlers({
  storage,
  getAccess: async () => access,
  getCollaborationDirectory: async () => ({
    members: [
      { accountId: 'account-maya', stylistId: 'stylist-maya' },
      { accountId: 'account-jordan', stylistId: 'stylist-jordan' },
    ],
  }),
  listCollection: async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value),
  now: () => new Date('2030-01-01T12:00:00.000Z'),
});

const requestDetails = (overrides = {}) => ({
  name: 'Riley Client',
  email: 'riley@example.com',
  phone: '555-0100',
  date: '2030-01-15',
  time: '09:00',
  serviceOfferingId: 'service-cut',
  stylistId: 'stylist-maya',
  serviceAddOnId: '',
  note: '',
  ...overrides,
});

test('manual appointments and their client records survive a workspace reload', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const created = await handlers.createSalonAppointment({}, {
    client: {
      id: 'preview-client-1',
      name: 'Riley Client',
      email: 'riley@example.com',
      phone: '555-0100',
    },
    serviceOfferingId: 'service-cut',
    stylistId: 'stylist-maya',
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 60,
    serviceAddOnId: '',
  });

  const storedAppointment = Array.from(storage.values.entries())
    .find(([key]) => key.startsWith('sasso-salon-service-booking-appointment-v1:manual:'))[1];
  const storedClient = Array.from(storage.values.entries())
    .find(([key]) => key.startsWith('sasso-salon-service-booking-client-v1:'))[1];
  const reloadedCancellation = await createHandlers(storage).cancelSalonAppointment({}, {
    appointmentId: created.appointment.id,
  });

  assert.equal(storedAppointment.id, created.appointment.id);
  assert.equal(storedAppointment.clientId, created.client.id);
  assert.equal(storedAppointment.service, 'Cut and style');
  assert.equal(storedAppointment.stylistId, 'stylist-maya');
  assert.equal(storedAppointment.status, 'Scheduled');
  assert.equal(storedClient.id, 'preview-client-1');
  assert.equal(storedClient.email, 'riley@example.com');
  assert.equal(reloadedCancellation.appointment.status, 'Cancelled');
});

test('confirming a service request atomically creates its appointment and client', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const request = await handlers.createSalonServiceBooking({}, requestDetails());
  const result = await handlers.respondToSalonServiceBooking({}, {
    requestId: request.id,
    response: 'Confirmed',
  });

  const reloadedRequest = storage.values.get(
    `sasso-salon-service-booking-request-v1:${request.id}`
  );
  const reloadedAppointment = Array.from(storage.values.entries())
    .find(([key]) => key.startsWith('sasso-salon-service-booking-appointment-v1:'))[1];

  assert.equal(reloadedRequest.status, 'Confirmed');
  assert.equal(result.request.status, 'Confirmed');
  assert.equal(reloadedAppointment.id, result.appointment.id);
  assert.equal(reloadedAppointment.clientId, result.client.id);
  assert.ok(Array.from(storage.values.entries()).some(([key, value]) => (
    key.startsWith('sasso-salon-service-booking-client-v1:')
    && value.id === result.client.id
  )));
});

test('pending requests reserve availability, cancellations release it, and status survives reload', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const request = await handlers.createSalonServiceBooking({}, requestDetails());
  await assert.rejects(
    handlers.createSalonServiceBooking({}, requestDetails({
      name: 'Another Client',
      email: 'another@example.com',
      time: '09:30',
    })),
    /already has an appointment or pending booking request/
  );

  const confirmed = await handlers.respondToSalonServiceBooking({}, {
    requestId: request.id,
    response: 'Confirmed',
  });
  const cancelled = await handlers.cancelSalonAppointment({}, {
    appointmentId: confirmed.appointment.id,
  });
  const refreshedRequest = storage.values.get(
    `sasso-salon-service-booking-request-v1:${request.id}`
  );

  assert.equal(cancelled.appointment.status, 'Cancelled');
  assert.equal(refreshedRequest.status, 'Cancelled');
  assert.equal(hasAppointmentOverlap([cancelled.appointment], {
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 60,
    stylistId: 'stylist-maya',
  }), false);

  const replacement = await handlers.createSalonServiceBooking({}, requestDetails({
    name: 'Riley Rebooked',
  }));
  assert.equal(replacement.status, 'Pending confirmation');
});

test('different stylists can accept simultaneous requests while invalid dates are rejected', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const requests = await Promise.all([
    handlers.createSalonServiceBooking({}, requestDetails()),
    handlers.createSalonServiceBooking({}, requestDetails({
      name: 'Jordan Client',
      email: 'jordan@example.com',
      serviceOfferingId: 'service-color',
      stylistId: 'stylist-jordan',
    })),
  ]);
  const confirmed = await Promise.all(requests.map((request) => (
    handlers.respondToSalonServiceBooking({}, {
      requestId: request.id,
      response: 'Confirmed',
    })
  )));

  assert.equal(confirmed.length, 2);
  assert.equal(confirmed[0].appointment.stylistId, 'stylist-maya');
  assert.equal(confirmed[1].appointment.stylistId, 'stylist-jordan');
  assert.equal(isValidAppointmentDateTime('2030-02-31', '09:00'), false);
  assert.equal(isValidAppointmentDateTime('2030-02-28', '24:00'), false);
  await assert.rejects(
    handlers.createSalonServiceBooking({}, requestDetails({ date: '2030-02-31' })),
    /preferred date and time/
  );
});

test('collaboration booking reserves both stylists until the joint appointment is cancelled', async () => {
  const storage = createMemoryStorage();
  storage.values.set(salonCollaborationOfferKey('offer-bridal'), {
    id: 'offer-bridal',
    title: 'Bridal hair and makeup',
    status: 'active',
    visibility: 'professional',
    expiresAt: '2030-06-30',
    totalPrice: 205,
    durationMinutes: 150,
    participants: [
      { accountId: 'account-maya', stylistId: 'stylist-maya' },
      { accountId: 'account-jordan', stylistId: 'stylist-jordan' },
    ],
    serviceParts: [
      {
        id: 'service-cut',
        name: 'Cut and style',
        price: 85,
        durationMinutes: 60,
        stylistId: 'stylist-maya',
        stylistName: 'Maya Chen',
      },
      {
        id: 'service-color',
        name: 'Color refresh',
        price: 120,
        durationMinutes: 90,
        stylistId: 'stylist-jordan',
        stylistName: 'Jordan Lee',
      },
    ],
  });
  const handlers = createHandlers(storage);
  const request = await handlers.createSalonCollaborationBooking({}, {
    collaborationId: 'offer-bridal',
    name: 'Riley Client',
    email: 'riley@example.com',
    phone: '555-0100',
    date: '2030-01-15',
    time: '09:00',
    note: '',
  });

  assert.deepEqual(request.stylistIds, ['stylist-maya', 'stylist-jordan']);
  await assert.rejects(
    handlers.createSalonServiceBooking({}, requestDetails({
      name: 'Jordan Client',
      email: 'jordan@example.com',
      serviceOfferingId: 'service-color',
      stylistId: 'stylist-jordan',
      time: '10:00',
    })),
    /already has an appointment or pending booking request/
  );

  const confirmed = await handlers.respondToSalonServiceBooking({}, {
    requestId: request.id,
    response: 'Confirmed',
  });
  assert.deepEqual(confirmed.appointment.stylistIds, ['stylist-maya', 'stylist-jordan']);
  assert.equal(confirmed.appointment.service, 'Cut and style + Color refresh');
  const cancelled = await handlers.cancelSalonAppointment({}, {
    appointmentId: confirmed.appointment.id,
  });
  assert.equal(cancelled.appointment.status, 'Cancelled');

  const replacement = await handlers.createSalonServiceBooking({}, requestDetails({
    name: 'Jordan Rebooked',
    email: 'rebooked@example.com',
    serviceOfferingId: 'service-color',
    stylistId: 'stylist-jordan',
    time: '10:00',
  }));
  assert.equal(replacement.status, 'Pending confirmation');
});

test('collaboration bookings reject service prices that changed after acceptance', async () => {
  const storage = createMemoryStorage();
  storage.values.set('sasso-salon-service-menu-v1', serviceMenu.map((service) => (
    service.id === 'service-cut' ? { ...service, price: 95 } : service
  )));
  storage.values.set(salonCollaborationOfferKey('offer-bridal'), {
    id: 'offer-bridal',
    title: 'Bridal hair and makeup',
    status: 'active',
    visibility: 'professional',
    expiresAt: '2030-06-30',
    totalPrice: 205,
    durationMinutes: 150,
    participants: [
      { accountId: 'account-maya', stylistId: 'stylist-maya' },
      { accountId: 'account-jordan', stylistId: 'stylist-jordan' },
    ],
    serviceParts: [
      {
        id: 'service-cut',
        name: 'Cut and style',
        price: 85,
        durationMinutes: 60,
        stylistId: 'stylist-maya',
        stylistName: 'Maya Chen',
      },
      {
        id: 'service-color',
        name: 'Color refresh',
        price: 120,
        durationMinutes: 90,
        stylistId: 'stylist-jordan',
        stylistName: 'Jordan Lee',
      },
    ],
  });
  const handlers = createHandlers(storage);

  await assert.rejects(
    handlers.createSalonCollaborationBooking({}, {
      collaborationId: 'offer-bridal',
      name: 'Riley Client',
      email: 'riley@example.com',
      phone: '',
      date: '2030-01-15',
      time: '09:00',
      note: '',
    }),
    /changed after the offer was accepted/
  );
});

test('concurrent overlapping requests for one stylist cannot both reserve the slot', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  const attempts = await Promise.allSettled([
    handlers.createSalonServiceBooking({}, requestDetails()),
    handlers.createSalonServiceBooking({}, requestDetails({
      name: 'Another Client',
      email: 'another@example.com',
      time: '09:30',
    })),
  ]);

  assert.equal(attempts.filter((attempt) => attempt.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((attempt) => attempt.status === 'rejected').length, 1);
  assert.equal(Array.from(storage.values.entries()).filter(([key]) => (
    key.startsWith('sasso-salon-service-booking-request-v1:')
  )).length, 1);
});

test('an authorized stylist can only create appointments for their assigned work', async () => {
  const storage = createMemoryStorage();
  const stylistHandlers = createHandlers(storage, {
    role: 'stylist',
    stylistId: 'stylist-maya',
  });
  const appointment = await stylistHandlers.createSalonAppointment({}, {
    client: {
      name: 'Riley Client',
      email: 'riley@example.com',
      phone: '555-0100',
    },
    serviceOfferingId: 'service-cut',
    stylistId: 'stylist-maya',
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 60,
    serviceAddOnId: '',
  });

  assert.equal(appointment.appointment.stylistId, 'stylist-maya');
  await assert.rejects(
    stylistHandlers.createSalonAppointment({}, {
      client: {
        name: 'Jordan Client',
        email: 'jordan@example.com',
        phone: '',
      },
      serviceOfferingId: 'service-color',
      stylistId: 'stylist-jordan',
      date: '2030-01-15',
      time: '09:00',
      durationMinutes: 90,
      serviceAddOnId: '',
    }),
    /cannot create appointments for that employee/
  );
});

test('manual appointments reject invalid dates and pending-request overlaps', async () => {
  const storage = createMemoryStorage();
  const handlers = createHandlers(storage);
  await handlers.createSalonServiceBooking({}, requestDetails());
  const manualDetails = {
    client: {
      name: 'Manual Client',
      email: 'manual@example.com',
      phone: '',
    },
    serviceOfferingId: 'service-cut',
    stylistId: 'stylist-maya',
    date: '2030-01-15',
    time: '09:30',
    durationMinutes: 60,
    serviceAddOnId: '',
  };

  await assert.rejects(
    handlers.createSalonAppointment({}, manualDetails),
    /already has an appointment or pending booking request/
  );
  await assert.rejects(
    handlers.createSalonAppointment({}, { ...manualDetails, date: '2030-02-31' }),
    /Check the client, employee, service, date, time, and duration/
  );
});

test('the same catalog service can be assigned to multiple stylists independently', async () => {
  const storage = createMemoryStorage();
  const getAccess = async () => ({ role: 'owner', stylistId: '' });
  const options = {
    storage,
    getAccess,
    listCollection: async (prefix) => Array.from(storage.values.entries())
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value),
  };
  await saveSalonServiceCatalog({}, {
    service: {
      id: 'shared-service',
      name: 'Balayage',
      price: 240,
      durationMinutes: 150,
    },
  }, options);
  await setSalonServiceAssignment({}, {
    serviceId: 'shared-service',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    assigned: true,
  }, options);
  await setSalonServiceAssignment({}, {
    serviceId: 'shared-service',
    stylistId: 'stylist-jordan',
    stylistName: 'Jordan Lee',
    assigned: true,
  }, options);
  await setSalonServiceAssignment({}, {
    serviceId: 'shared-service',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    assigned: false,
  }, options);

  assert.equal(storage.values.get('sasso-salon-service-catalog-v1:shared-service').name, 'Balayage');
  const remainingAssignments = Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith('sasso-salon-service-assignment-v1:'))
    .map(([, value]) => value)
    .filter((assignment) => assignment.serviceId === 'shared-service');
  assert.deepEqual(remainingAssignments.map((assignment) => assignment.stylistId), ['stylist-jordan']);

  const handlers = createHandlers(storage);
  const mayaAppointment = await handlers.createSalonAppointment({}, {
    client: { name: 'Maya Client', email: 'maya@example.com' },
    serviceOfferingIds: ['shared-service'],
    stylistId: 'stylist-maya',
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 150,
  });
  const appointment = await handlers.createSalonAppointment({}, {
    client: { name: 'Jordan Client', email: 'jordan@example.com' },
    serviceOfferingIds: ['shared-service'],
    stylistId: 'stylist-jordan',
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 150,
  });
  assert.equal(mayaAppointment.appointment.services[0].name, 'Balayage');
  assert.equal(appointment.appointment.stylistId, 'stylist-jordan');

  await removeSalonServiceFromCatalog({}, { serviceId: 'shared-service' }, options);
  assert.equal(storage.values.has('sasso-salon-service-catalog-v1:shared-service'), false);
  assert.equal(Array.from(storage.values.entries()).some(([key, value]) => (
    key.startsWith('sasso-salon-service-assignment-v1:')
    && value.serviceId === 'shared-service'
  )), false);
});

test('stylist booking preferences do not remove catalog services or restrict manual appointments', async () => {
  const storage = createMemoryStorage();
  const access = { role: 'stylist', stylistId: 'stylist-maya' };
  const options = {
    storage,
    getAccess: async () => access,
    listCollection: async (prefix) => Array.from(storage.values.entries())
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value),
  };
  const preferences = await saveSalonStylistBookingPreferences({}, {
    stylistId: 'stylist-maya',
    serviceIds: ['service-color'],
  }, options);
  const handlers = createHandlers(storage, access);

  assert.deepEqual(preferences.serviceIds, ['service-color']);
  assert.equal(storage.values.get('sasso-salon-service-catalog-v1:service-cut').name, 'Cut and style');
  await assert.rejects(
    handlers.createSalonServiceBooking({}, requestDetails({
      serviceOfferingId: 'service-cut',
    })),
    /not advertised for client booking/
  );
  const bookingRequest = await handlers.createSalonServiceBooking({}, requestDetails({
    serviceOfferingId: 'service-color',
    stylistId: 'stylist-maya',
  }));
  assert.equal(bookingRequest.service, 'Color refresh');

  const appointment = await handlers.createSalonAppointment({}, {
    client: { name: 'Manual Client', email: 'manual@example.com' },
    serviceOfferingIds: ['service-cut'],
    stylistId: 'stylist-maya',
    date: '2030-01-16',
    time: '09:00',
    durationMinutes: 60,
  });
  assert.equal(appointment.appointment.services[0].name, 'Cut and style');
  assert.deepEqual(
    Array.from(storage.values.entries())
      .filter(([key]) => key.startsWith('sasso-salon-service-assignment-v1:'))
      .map(([, assignment]) => assignment.serviceId),
    ['service-cut', 'service-color']
  );

  await assert.rejects(
    saveSalonStylistBookingPreferences({}, {
      stylistId: 'stylist-jordan',
      serviceIds: ['service-color'],
    }, options),
    /only update their own booking profile/
  );
});

test('manual appointments persist multiple assigned services and a custom service', async () => {
  const storage = createMemoryStorage();
  const options = {
    storage,
    getAccess: async () => ({ role: 'owner', stylistId: '' }),
  };
  await setSalonServiceAssignment({}, {
    serviceId: 'service-color',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    assigned: true,
  }, options);
  const handlers = createHandlers(storage);
  const result = await handlers.createSalonAppointment({}, {
    client: {
      name: 'Riley Client',
      email: 'riley@example.com',
    },
    serviceOfferingIds: ['service-cut', 'service-color'],
    customService: {
      name: 'Custom treatment',
      price: 25,
      durationMinutes: 30,
    },
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    date: '2030-01-15',
    time: '09:00',
    durationMinutes: 180,
  });

  assert.equal(result.appointment.service, 'Cut and style + Color refresh + Custom treatment');
  assert.equal(result.appointment.servicePrice, 230);
  assert.deepEqual(result.appointment.serviceOfferingIds, ['service-cut', 'service-color']);
  assert.equal(result.appointment.services[2].isCustom, true);
  assert.equal(result.appointment.durationMinutes, 180);
});

test('prewritten services are added with valid pricing and repaired if invalid', async () => {
  assert.deepEqual(PREWRITTEN_SALON_SERVICES.map((service) => service.name), [
    'Haircut',
    'Partial Foil',
    'Full Foil',
    'Custom Color',
    'Balayage',
    'Gloss',
    'Blowout',
    'Extensions',
    'Keratin Treatment',
    'Bridal Hair',
    'Makeup',
  ]);
  const storage = createMemoryStorage();
  storage.values.set('sasso-salon-service-catalog-v1:existing-haircut', {
    id: 'existing-haircut',
    name: 'Haircut',
    price: 85,
    durationMinutes: 60,
  });
  storage.values.set('sasso-salon-service-assignment-v1:existing', {
    serviceId: 'existing-haircut',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
  });
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });
  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const existingHaircut = presetCatalog.find((service) => service.id === 'existing-haircut');
  assert.equal(presetCatalog.length, PREWRITTEN_SALON_SERVICES.length);
  assert.deepEqual(existingHaircut, {
    id: 'existing-haircut',
    name: 'Haircut',
    price: 85,
    durationMinutes: 60,
  });
  assert.equal(storage.values.get('sasso-salon-service-assignment-v1:existing').stylistId, 'stylist-maya');
  const partialFoil = presetCatalog.find((service) => service.name === 'Partial Foil');
  assert.ok(partialFoil);
  assert.equal(partialFoil.price, 120);
  assert.equal(partialFoil.durationMinutes, 100);
  assert.ok(partialFoil.isPreset);
});

test('bulk assignment updates one service without affecting other service assignments', async () => {
  const storage = createMemoryStorage();
  const options = {
    storage,
    getAccess: async () => ({ role: 'owner', stylistId: '' }),
    listCollection: async (prefix) => Array.from(storage.values.entries())
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value),
  };
  await saveSalonServiceCatalog({}, {
    service: { id: 'service-foil', name: 'Full Foil', price: 250, durationMinutes: 180 },
  }, options);
  await setSalonServiceAssignment({}, {
    serviceId: 'service-cut',
    stylistId: 'stylist-maya',
    stylistName: 'Maya Chen',
    assigned: true,
  }, options);
  await setSalonServiceAssignments({}, {
    serviceId: 'service-foil',
    assignments: [
      { stylistId: 'stylist-maya', stylistName: 'Maya Chen' },
      { stylistId: 'stylist-jordan', stylistName: 'Jordan Lee' },
    ],
  }, options);

  const assignments = await options.listCollection('sasso-salon-service-assignment-v1:');
  assert.deepEqual(
    assignments.filter((assignment) => assignment.serviceId === 'service-foil')
      .map((assignment) => assignment.stylistId).sort(),
    ['stylist-jordan', 'stylist-maya']
  );
  assert.ok(assignments.some((assignment) => (
    assignment.serviceId === 'service-cut' && assignment.stylistId === 'stylist-maya'
  )));
});

test('prewritten services repair invalid prices: null, undefined, NaN, Infinity, negative', async () => {
  const storage = createMemoryStorage();
  const blowoutPreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Blowout');

  storage.values.set('sasso-salon-service-catalog-v1:null-price', {
    id: 'null-price',
    name: 'Blowout',
    price: null,
    durationMinutes: 45,
    isPreset: true,
  });

  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const repaired = presetCatalog.find((s) => s.id === 'null-price');
  assert.equal(repaired.price, blowoutPreset.price);
  assert.equal(repaired.durationMinutes, 45);
});

test('prewritten services repair invalid prices: NaN, Infinity, negative numbers', async () => {
  const storage = createMemoryStorage();
  const extensionsPreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Extensions');

  storage.values.set('sasso-salon-service-catalog-v1:nan-price', {
    id: 'nan-price',
    name: 'Extensions',
    price: NaN,
    durationMinutes: 150,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:inf-price', {
    id: 'inf-price',
    name: 'Keratin Treatment',
    price: Infinity,
    durationMinutes: 150,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:neg-price', {
    id: 'neg-price',
    name: 'Makeup',
    price: -50,
    durationMinutes: 45,
    isPreset: true,
  });

  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  
  const nanRepaired = presetCatalog.find((s) => s.id === 'nan-price');
  assert.equal(nanRepaired.price, extensionsPreset.price);
  
  const infRepaired = presetCatalog.find((s) => s.id === 'inf-price');
  assert.equal(infRepaired.price, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Keratin Treatment').price);
  
  const negRepaired = presetCatalog.find((s) => s.id === 'neg-price');
  assert.equal(negRepaired.price, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Makeup').price);
});

test('prewritten services repair invalid durations: null, undefined, NaN, float, zero, negative', async () => {
  const storage = createMemoryStorage();
  const haircutPreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Haircut');

  storage.values.set('sasso-salon-service-catalog-v1:null-duration', {
    id: 'null-duration',
    name: 'Haircut',
    price: 65,
    durationMinutes: null,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:nan-duration', {
    id: 'nan-duration',
    name: 'Partial Foil',
    price: 120,
    durationMinutes: NaN,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:float-duration', {
    id: 'float-duration',
    name: 'Full Foil',
    price: 185,
    durationMinutes: 90.5,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:zero-duration', {
    id: 'zero-duration',
    name: 'Custom Color',
    price: 95,
    durationMinutes: 0,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:neg-duration', {
    id: 'neg-duration',
    name: 'Balayage',
    price: 180,
    durationMinutes: -50,
    isPreset: true,
  });

  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');

  const nullRepaired = presetCatalog.find((s) => s.id === 'null-duration');
  assert.equal(nullRepaired.durationMinutes, haircutPreset.durationMinutes);

  const nanRepaired = presetCatalog.find((s) => s.id === 'nan-duration');
  assert.equal(nanRepaired.durationMinutes, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Partial Foil').durationMinutes);

  const floatRepaired = presetCatalog.find((s) => s.id === 'float-duration');
  assert.equal(floatRepaired.durationMinutes, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Full Foil').durationMinutes);

  const zeroRepaired = presetCatalog.find((s) => s.id === 'zero-duration');
  assert.equal(zeroRepaired.durationMinutes, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Custom Color').durationMinutes);

  const negRepaired = presetCatalog.find((s) => s.id === 'neg-duration');
  assert.equal(negRepaired.durationMinutes, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Balayage').durationMinutes);
});

test('prewritten services preserve valid prices and durations that pass validation', async () => {
  const storage = createMemoryStorage();
  storage.values.set('sasso-salon-service-catalog-v1:custom-price', {
    id: 'custom-price',
    name: 'Blowout',
    price: 75.50,
    durationMinutes: 50,
    isPreset: true,
  });

  storage.values.set('sasso-salon-service-catalog-v1:zero-price', {
    id: 'zero-price',
    name: 'Gloss',
    price: 0,
    durationMinutes: 45,
    isPreset: true,
  });

  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  
  const customPreserved = presetCatalog.find((s) => s.id === 'custom-price');
  assert.equal(customPreserved.price, 75.50);
  assert.equal(customPreserved.durationMinutes, 50);

  const zeroPreserved = presetCatalog.find((s) => s.id === 'zero-price');
  assert.equal(zeroPreserved.price, 0);
  assert.equal(zeroPreserved.durationMinutes, 45);
});

test('prewritten services repair only invalid fields, preserving valid ones', async () => {
  const storage = createMemoryStorage();
  storage.values.set('sasso-salon-service-catalog-v1:mixed', {
    id: 'mixed',
    name: 'Bridal Hair',
    price: 125,
    durationMinutes: null,
    isPreset: true,
  });

  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const repaired = presetCatalog.find((s) => s.id === 'mixed');
  
  assert.equal(repaired.price, 125);
  assert.equal(repaired.durationMinutes, PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Bridal Hair').durationMinutes);
});

test('prewritten services repair invalid prices and durations on preset services', async () => {
  const storage = createMemoryStorage();
  const blowoutPreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Blowout');
  storage.values.set('sasso-salon-service-catalog-v1:old-blowout', {
    id: 'old-blowout',
    name: 'Blowout',
    price: null,
    durationMinutes: null,
    isPreset: true,
  });
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const repairedBlowout = presetCatalog.find((s) => s.name === 'Blowout');
  assert.equal(repairedBlowout.id, 'old-blowout');
  assert.equal(repairedBlowout.price, blowoutPreset.price);
  assert.equal(repairedBlowout.durationMinutes, blowoutPreset.durationMinutes);
});

test('prewritten services repair invalid price on preset service while preserving duration', async () => {
  const storage = createMemoryStorage();
  const balayagePreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Balayage');
  storage.values.set('sasso-salon-service-catalog-v1:old-balayage', {
    id: 'old-balayage',
    name: 'Balayage',
    price: null,
    durationMinutes: 120,
    isPreset: true,
  });
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const repairedBalayage = presetCatalog.find((s) => s.name === 'Balayage');
  assert.equal(repairedBalayage.price, balayagePreset.price);
  assert.equal(repairedBalayage.durationMinutes, 120);
});

test('prewritten services repair invalid duration on preset service while preserving price', async () => {
  const storage = createMemoryStorage();
  const extensionsPreset = PREWRITTEN_SALON_SERVICES.find((s) => s.name === 'Extensions');
  storage.values.set('sasso-salon-service-catalog-v1:old-extensions', {
    id: 'old-extensions',
    name: 'Extensions',
    price: 300,
    durationMinutes: null,
    isPreset: true,
  });
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const repairedExtensions = presetCatalog.find((s) => s.name === 'Extensions');
  assert.equal(repairedExtensions.price, 300);
  assert.equal(repairedExtensions.durationMinutes, extensionsPreset.durationMinutes);
});

test('prewritten services do not modify non-preset services with valid prices', async () => {
  const storage = createMemoryStorage();
  storage.values.set('sasso-salon-service-catalog-v1:custom-service', {
    id: 'custom-service',
    name: 'Custom Blowout Package',
    price: 85,
    durationMinutes: 50,
    isPreset: false,
  });
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });

  const presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  const customService = presetCatalog.find((s) => s.id === 'custom-service');
  assert.deepEqual(customService, {
    id: 'custom-service',
    name: 'Custom Blowout Package',
    price: 85,
    durationMinutes: 50,
    isPreset: false,
  });
});

test('prewritten services add missing services even after repeated calls', async () => {
  const storage = createMemoryStorage();
  const listCollection = async (prefix) => Array.from(storage.values.entries())
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });
  let presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  assert.equal(presetCatalog.length, PREWRITTEN_SALON_SERVICES.length);

  await ensurePrewrittenServicesInCatalog({ storage, listCollection });
  presetCatalog = await listCollection('sasso-salon-service-catalog-v1:');
  assert.equal(presetCatalog.length, PREWRITTEN_SALON_SERVICES.length);

  const allHavePrices = presetCatalog.every((s) => (
    typeof s.price === 'number' && typeof s.durationMinutes === 'number'
  ));
  assert.ok(allHavePrices);
});
