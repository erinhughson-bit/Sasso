import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  hasAppointmentOverlap,
  isValidAppointmentDateTime,
} from './bookingSchedule.js';

const candidate = {
  date: '2030-01-15',
  time: '09:00',
  durationMinutes: 60,
  stylistId: 'stylist-maya',
};

test('detects an overlapping manual appointment without a booking request ID', () => {
  assert.equal(hasAppointmentOverlap([{
    ...candidate,
    id: 'manual-appointment',
    status: 'Scheduled',
  }], candidate), true);
});

test('allows appointments at the same time for different stylists', () => {
  assert.equal(hasAppointmentOverlap([{
    ...candidate,
    stylistId: 'stylist-jordan',
    status: 'Confirmed',
  }], candidate), false);
});

test('allows non-overlapping appointments for the same stylist', () => {
  assert.equal(hasAppointmentOverlap([{
    ...candidate,
    time: '10:00',
    status: 'Confirmed',
  }], candidate), false);
});

test('treats a pending booking request as a reserved appointment', () => {
  assert.equal(hasAppointmentOverlap([{
    ...candidate,
    time: '09:30',
    status: 'Pending confirmation',
  }], candidate), true);
});

test('ignores cancelled appointments and declined requests', () => {
  assert.equal(hasAppointmentOverlap([
    { ...candidate, status: 'Cancelled' },
    { ...candidate, status: 'Declined' },
  ], candidate), false);
});

test('detects overlaps that cross midnight', () => {
  assert.equal(hasAppointmentOverlap([{
    ...candidate,
    date: '2030-01-14',
    time: '23:30',
    durationMinutes: 60,
    status: 'Confirmed',
  }], {
    ...candidate,
    date: '2030-01-15',
    time: '00:00',
    durationMinutes: 30,
  }), true);
});

test('rejects calendar-invalid dates and out-of-range times', () => {
  assert.equal(isValidAppointmentDateTime('2030-02-31', '09:00'), false);
  assert.equal(isValidAppointmentDateTime('2030-04-31', '09:00'), false);
  assert.equal(isValidAppointmentDateTime('2030-02-28', '24:00'), false);
  assert.equal(isValidAppointmentDateTime('2030-02-28', '09:60'), false);
  assert.equal(isValidAppointmentDateTime('2030-02-28', '09:00'), true);
});

test('invalid candidate date-times are not treated as valid overlap checks', () => {
  assert.equal(hasAppointmentOverlap([candidate], {
    ...candidate,
    date: '2030-02-31',
  }), false);
});
