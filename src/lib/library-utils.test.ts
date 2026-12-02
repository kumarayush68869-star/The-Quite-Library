import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  calculateOvertimeMinutes,
  calculatePlanApplicationTotal,
  calculateStudentBalance,
  evaluateGeofence,
  formatApplicationNumber,
  formatLibraryId,
  formatReceiptNo,
  formatRupees,
  isMinorApplicant,
  renumberStudentsConsecutively,
} from './library-utils';
import { hasPermission } from './access';

test('ID and receipt formatting matches exact zero-padded formats', () => {
  assert.equal(formatLibraryId(1), 'LIB-001');
  assert.equal(formatLibraryId(24), 'LIB-024');
  assert.equal(formatReceiptNo(1), 'RCT-00001');
  assert.equal(formatReceiptNo(123), 'RCT-00123');
  assert.equal(formatApplicationNumber(1), 'APP-00001');
  assert.equal(formatApplicationNumber(42), 'APP-00042');
  assert.equal(formatRupees(1400), '₹1,400');
});

test('student balance follows totalFee - discount - payments + refunds and never displays negative dues', () => {
  const res1 = calculateStudentBalance(
    { totalFee: 1400, discount: 0 },
    [{ amount: 800, type: 'payment' }]
  );
  assert.equal(res1.dueAmount, 600);
  assert.equal(res1.totalPaid, 800);

  const res2 = calculateStudentBalance(
    { totalFee: 1400, discount: 200 },
    [
      { amount: 1400, type: 'payment' },
      { amount: 100, type: 'refund' },
    ]
  );
  assert.equal(res2.rawBalance, -100);
  assert.equal(res2.dueAmount, 0);
});

test('renumberStudentsConsecutively removes gaps after deletion', () => {
  const remaining = renumberStudentsConsecutively([
    { id: 'b', libraryNumber: 2, libraryId: 'LIB-002' },
    { id: 'c', libraryNumber: 3, libraryId: 'LIB-003' },
  ]);
  assert.deepEqual(
    remaining.map((s) => ({ id: s.id, num: s.libraryNumber, lib: s.libraryId })),
    [
      { id: 'b', num: 1, lib: 'LIB-001' },
      { id: 'c', num: 2, lib: 'LIB-002' },
    ]
  );
});

test('application fee total adds plan price + admissionFee + deposit', () => {
  assert.equal(
    calculatePlanApplicationTotal({ price: 1400, admissionFee: 200, deposit: 500 }),
    2100
  );
});

test('membership expiry date adds validityDays cleanly', () => {
  assert.equal(addDaysToDateKey('2026-12-01', 30), '2026-12-31');
  assert.equal(addDaysToDateKey('2026-01-01', 90), '2026-04-01');
});

test('daily overtime calculates minutes beyond dailyHours * 60', () => {
  assert.equal(calculateOvertimeMinutes(200, 4), 0);
  assert.equal(calculateOvertimeMinutes(265, 4), 25);
});

test('geofence evaluation validates radius, accuracy, and gpsEnabled toggle', () => {
  const inside = evaluateGeofence({
    gpsEnabled: true,
    libraryLat: 28.6814,
    libraryLng: 77.2225,
    geofenceRadius: 50,
    minAccuracy: 100,
    lat: 28.68145,
    lng: 77.22255,
    accuracy: 15,
  });
  assert.equal(inside.ok, true);

  const outside = evaluateGeofence({
    gpsEnabled: true,
    libraryLat: 28.6814,
    libraryLng: 77.2225,
    geofenceRadius: 50,
    minAccuracy: 100,
    lat: 28.69,
    lng: 77.23,
    accuracy: 15,
  });
  assert.equal(outside.ok, false);
  assert.match(outside.message, /away from the library/i);

  const disabled = evaluateGeofence({
    gpsEnabled: false,
    libraryLat: 28.6814,
    libraryLng: 77.2225,
    geofenceRadius: 50,
    minAccuracy: 100,
    lat: null,
    lng: null,
    accuracy: null,
  });
  assert.equal(disabled.ok, true);
});

test('isMinorApplicant detects under-18 applicants accurately', () => {
  const ref = new Date(Date.UTC(2026, 11, 1)); // 2026-12-01
  assert.equal(isMinorApplicant('2010-05-15', ref), true);
  assert.equal(isMinorApplicant('2005-05-15', ref), false);
});

test('RBAC permissions enforce manage-implies-view and Owner full access', () => {
  assert.equal(
    hasPermission({ role: 'admin', permissions: [] }, 'applications.manage'),
    true
  );
  assert.equal(
    hasPermission({ role: 'user', permissions: ['applications.manage'] }, 'applications.view'),
    true
  );
  assert.equal(
    hasPermission({ role: 'user', permissions: ['applications.view'] }, 'applications.manage'),
    false
  );
  assert.equal(
    hasPermission({ role: 'user', permissions: ['students.view'] }, 'applications.view'),
    false
  );
});
