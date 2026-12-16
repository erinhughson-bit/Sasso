import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAccessStylistWork,
  canManageSalonBookings,
  isSalonManagementRole,
  projectSalonWorkspaceForRole,
} from './salonPermissions.js';

test('only owners and managers receive salon management permissions', () => {
  assert.equal(isSalonManagementRole('owner'), true);
  assert.equal(isSalonManagementRole('manager'), true);
  assert.equal(isSalonManagementRole('stylist'), false);
  assert.equal(isSalonManagementRole('receptionist'), false);
});

test('receptionists can manage bookings but not salon-wide settings', () => {
  assert.equal(canManageSalonBookings('receptionist'), true);
  assert.equal(isSalonManagementRole('receptionist'), false);
});

test('stylists can access only work assigned to their profile', () => {
  const access = { role: 'stylist', stylistId: 'stylist-maya' };
  assert.equal(canAccessStylistWork(access, 'stylist-maya'), true);
  assert.equal(canAccessStylistWork(access, 'stylist-jordan'), false);
  assert.equal(canAccessStylistWork(access, ['stylist-maya', 'stylist-jordan']), true);
  assert.equal(canAccessStylistWork(
    { role: 'stylist', stylistId: 'stylist-sam' },
    ['stylist-maya', 'stylist-jordan']
  ), false);
});

test('owners, managers, and receptionists can access bookings for any stylist', () => {
  ['owner', 'manager', 'receptionist'].forEach((role) => {
    assert.equal(canAccessStylistWork({ role, stylistId: '' }, 'stylist-maya'), true);
  });
});

test('workspace restores feature records without exposing management history to staff', () => {
  const workspace = {
    serviceMenu: [],
    bookingRequests: [],
    appointments: [],
    clients: [],
    inventoryItems: [{ id: 'item-1' }],
    retailProducts: [{ id: 'retail-1' }],
    inventoryHistory: [{ id: 'history-1', clientName: 'Client' }],
    communityEvents: [{ id: 'event-1' }],
  };
  for (const role of ['owner', 'manager', 'stylist', 'receptionist']) {
    const result = projectSalonWorkspaceForRole({
      ...workspace,
      access: { role, stylistId: 'stylist-1' },
    });
    assert.deepEqual(result.communityEvents, workspace.communityEvents);
    assert.deepEqual(result.retailProducts, role === 'receptionist' ? [] : workspace.retailProducts);
    assert.deepEqual(result.inventoryHistory,
      role === 'owner' || role === 'manager' ? workspace.inventoryHistory : []);
    assert.deepEqual(result.inventoryItems, role === 'receptionist' ? [] : workspace.inventoryItems);
  }
});

test('receptionist workspace includes booking contacts but omits sensitive records', () => {
  const result = projectSalonWorkspaceForRole({
    access: { role: 'receptionist', stylistId: '' },
    serviceMenu: [{ id: 'cut', stylistId: 'stylist-maya', price: 80 }],
    activeModules: { inventory: true, retail: true },
    bookingRequests: [{
      id: 'request-1',
      name: 'Client One',
      email: 'client@example.com',
      phone: '+15551234567',
      date: '2026-06-10',
      time: '10:00',
      serviceOfferingId: 'cut',
      service: 'Haircut',
      servicePrice: 80,
      durationMinutes: 60,
      stylistId: 'stylist-maya',
      stylistName: 'Maya',
      serviceAddOn: { id: 'gloss', name: 'Gloss', price: 15 },
      note: 'Private client note',
      status: 'Cancelled',
    }],
    appointments: [{
      id: 'appointment-1',
      serviceBookingRequestId: 'request-1',
      clientId: 'client-1',
      date: '2026-06-10',
      time: '10:00',
      service: 'Haircut',
      servicePrice: 80,
      durationMinutes: 60,
      status: 'Cancelled',
      cancelledAt: '2026-06-10T11:00:00.000Z',
      stylistId: 'stylist-maya',
      stylistName: 'Maya',
      notes: 'Private appointment note',
      formulaItems: [{ productName: 'Color A' }],
      retailItems: [{ productName: 'Product B' }],
    }],
    clients: [{
      id: 'client-1',
      name: 'Client One',
      initials: 'CO',
      email: 'client@example.com',
      phone: '+15551234567',
      birthday: '1990-01-01',
      preference: 'Private preference',
      history: ['Private history'],
    }],
  });

  assert.deepEqual(result.activeModules, { inventory: false, retail: false });
  assert.deepEqual(result.bookingRequests[0].serviceAddOn, { id: 'gloss', name: 'Gloss' });
  assert.equal('note' in result.bookingRequests[0], false);
  assert.equal('servicePrice' in result.bookingRequests[0], false);
  assert.equal('formulaItems' in result.appointments[0], false);
  assert.equal('notes' in result.appointments[0], false);
  assert.equal('retailItems' in result.appointments[0], false);
  assert.equal(result.appointments[0].cancelledAt, '2026-06-10T11:00:00.000Z');
  assert.equal('birthday' in result.clients[0], false);
  assert.equal('preference' in result.clients[0], false);
  assert.equal('history' in result.clients[0], false);
});

test('stylist workspace limits bookings, clients, and service menu to the assigned profile', () => {
  const result = projectSalonWorkspaceForRole({
    access: { role: 'stylist', stylistId: 'stylist-maya' },
    serviceMenu: [
      { id: 'maya-cut', stylistId: 'stylist-maya' },
      { id: 'jordan-cut', stylistId: 'stylist-jordan' },
    ],
    activeModules: { inventory: true, retail: true },
    bookingRequests: [
      { id: 'maya-request', stylistId: 'stylist-maya' },
      { id: 'jordan-request', stylistId: 'stylist-jordan' },
    ],
    appointments: [
      { id: 'maya-appointment', stylistId: 'stylist-maya', clientId: 'maya-client' },
      { id: 'jordan-appointment', stylistId: 'stylist-jordan', clientId: 'jordan-client' },
    ],
    clients: [
      { id: 'maya-client', preference: 'Maya client' },
      { id: 'jordan-client', preference: 'Jordan client' },
    ],
  });

  assert.deepEqual(result.serviceMenu.map((service) => service.id), ['maya-cut']);
  assert.deepEqual(result.bookingRequests.map((request) => request.id), ['maya-request']);
  assert.deepEqual(result.appointments.map((appointment) => appointment.id), ['maya-appointment']);
  assert.deepEqual(result.clients.map((client) => client.id), ['maya-client']);
});

test('all employees receive the shared catalog while assignments and booking profiles stay separate', () => {
  const workspace = {
    access: { role: 'stylist', stylistId: 'stylist-maya' },
    serviceCatalog: [
      { id: 'shared-cut', name: 'Haircut', price: 80, durationMinutes: 60 },
      { id: 'jordan-color', name: 'Color', price: 120, durationMinutes: 90 },
      { id: 'unassigned', name: 'Gloss', price: 30, durationMinutes: 30 },
    ],
    serviceAssignments: [
      { serviceId: 'shared-cut', stylistId: 'stylist-maya', stylistName: 'Maya' },
      { serviceId: 'shared-cut', stylistId: 'stylist-jordan', stylistName: 'Jordan' },
      { serviceId: 'jordan-color', stylistId: 'stylist-jordan', stylistName: 'Jordan' },
    ],
    serviceBookingProfiles: [
      { stylistId: 'stylist-maya', serviceIds: ['shared-cut'] },
      { stylistId: 'stylist-jordan', serviceIds: ['jordan-color'] },
    ],
    activeModules: { inventory: true, retail: true },
    bookingRequests: [],
    appointments: [],
    clients: [],
  };
  const stylistResult = projectSalonWorkspaceForRole(workspace);
  const managerResult = projectSalonWorkspaceForRole({
    ...workspace,
    access: { role: 'manager', stylistId: '' },
  });

  assert.deepEqual(stylistResult.serviceCatalog.map((service) => service.id), [
    'shared-cut',
    'jordan-color',
    'unassigned',
  ]);
  assert.deepEqual(stylistResult.serviceAssignments.map((assignment) => assignment.stylistId), [
    'stylist-maya',
  ]);
  assert.deepEqual(stylistResult.serviceMenu.map((service) => service.stylistId), [
    'stylist-maya',
  ]);
  assert.deepEqual(stylistResult.serviceBookingProfiles, workspace.serviceBookingProfiles);
  assert.deepEqual(managerResult.serviceCatalog.map((service) => service.id), [
    'shared-cut',
    'jordan-color',
    'unassigned',
  ]);
  assert.equal(managerResult.serviceMenu.length, 3);
});

test('collaborative booking records are visible to both assigned stylists only', () => {
  const result = projectSalonWorkspaceForRole({
    access: { role: 'stylist', stylistId: 'stylist-jordan' },
    serviceMenu: [],
    activeModules: { inventory: true, retail: true },
    bookingRequests: [
      { id: 'collaboration-request', stylistIds: ['stylist-maya', 'stylist-jordan'] },
      { id: 'unrelated-request', stylistId: 'stylist-sam' },
    ],
    appointments: [
      {
        id: 'collaboration-appointment',
        stylistIds: ['stylist-maya', 'stylist-jordan'],
        clientId: 'collaboration-client',
      },
      { id: 'unrelated-appointment', stylistId: 'stylist-sam', clientId: 'other-client' },
    ],
    clients: [
      { id: 'collaboration-client' },
      { id: 'other-client' },
    ],
  });

  assert.deepEqual(result.bookingRequests.map((request) => request.id), [
    'collaboration-request',
  ]);
  assert.deepEqual(result.appointments.map((appointment) => appointment.id), [
    'collaboration-appointment',
  ]);
  assert.deepEqual(result.clients.map((client) => client.id), [
    'collaboration-client',
  ]);
});
