import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSalonBookingProfiles } from './salonBookingPreferences.js';

test('booking preferences are separate from the shared catalog and retain legacy assigned choices', () => {
  const catalog = [
    { id: 'cut', name: 'Haircut' },
    { id: 'color', name: 'Color' },
    { id: 'gloss', name: 'Gloss' },
  ];
  const profiles = buildSalonBookingProfiles({
    serviceCatalog: catalog,
    serviceAssignments: [
      { serviceId: 'color', stylistId: 'stylist-maya', stylistName: 'Maya' },
    ],
    stylistProfiles: [
      { stylistId: 'stylist-jordan', stylistName: 'Jordan' },
    ],
    savedPreferences: [
      { stylistId: 'stylist-maya', serviceIds: ['color', 'gloss'] },
    ],
  });

  assert.deepEqual(catalog.map((service) => service.id), ['cut', 'color', 'gloss']);
  assert.deepEqual(profiles.find((profile) => profile.stylistId === 'stylist-maya').serviceIds, [
    'color',
    'gloss',
  ]);
  assert.deepEqual(profiles.find((profile) => profile.stylistId === 'stylist-jordan').serviceIds, [
    'cut',
    'color',
    'gloss',
  ]);
});

test('a saved empty profile preference hides every service from client booking without deleting it', () => {
  const catalog = [{ id: 'cut' }, { id: 'color' }];
  const profiles = buildSalonBookingProfiles({
    serviceCatalog: catalog,
    stylistProfiles: [{ stylistId: 'stylist-maya', stylistName: 'Maya' }],
    savedPreferences: [{ stylistId: 'stylist-maya', serviceIds: [] }],
  });

  assert.deepEqual(profiles[0].serviceIds, []);
  assert.deepEqual(catalog.map((service) => service.id), ['cut', 'color']);
});
